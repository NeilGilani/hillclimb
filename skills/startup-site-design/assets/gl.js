/* Real 3D in the browser: you describe a shape and its surfaces, this lights and renders it on the GPU.
   Copy this file's contents into the page; do not link to it.
   See references/worlds/render.md for how to use it.

   stage(canvas, { look, map, paint, ... }) starts drawing and returns { stop() }, or null without WebGL.

   look   'matte'  a solid subject in sunlight and sky light, on the page colour or on a dark glossy floor
          'glass'  a polished form with hard studio reflections, floating on the page colour
          'sea'    open water to the horizon under a sky, with your subject standing in it
   map    GLSL for `float map(vec3 p)`: the distance from p to the nearest surface. y is up.
   paint  GLSL for `vec3 paint(vec3 p, vec3 n)`: the surface colour at p (n is the surface direction).
   gloss  GLSL for `float gloss(vec3 p)`: 0 chalk, 0.3 painted metal, 0.8 polished.
   emit   GLSL for `vec3 emit(vec3 p)`: light the surface gives off itself (a lamp, a lit screen, a window at night).
   mono   true for a black-and-white picture.
   Helpers: sdSphere, sdBox, sdRound, sdTorus, sdCyl, sdCapsule, smin, rot, noise, fbm,
   seams (panel lines), hex(0xRRGGBB) for a colour, and T (seconds). */

const GL_LIB = `
float sdSphere(vec3 p, float r){ return length(p) - r; }
float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }
float sdRound(vec3 p, vec3 b, float r){ return sdBox(p, b - r) - r; }
float sdTorus(vec3 p, float R, float r){ return length(vec2(length(p.xz) - R, p.y)) - r; }
float sdCyl(vec3 p, float r, float h){ vec2 d = vec2(length(p.xz) - r, abs(p.y) - h); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }
float sdCapsule(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h) - r; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float a = 0., w = .5; for (int i = 0; i < 5; i++){ a += w * noise(p); p = p * 2.03 + 7.1; w *= .5; } return a; }
/* 1 on a panel, falling to 0 in the joints between panels of the given size. Multiply a colour by mix(.6, 1., seams(p, n, .5)). */
float seams(vec3 p, vec3 n, float size){ vec3 q = abs(fract(p / size + .5) - .5) * size;
  vec3 w = mix(smoothstep(vec3(0.), vec3(.014), q), vec3(1.), step(.7, abs(n))); return w.x * w.y * w.z; }
`;

const GL_COMMON = `
vec3 normalAt(vec3 p){ vec2 e = vec2(.0015, 0.);
  return normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx))); }
float march(vec3 ro, vec3 rd, out float near){ float t = 0.; near = 1e9;
  for (int i = 0; i < 120; i++){ float d = map(ro + rd * t); near = min(near, d / max(t, .001));
    if (d < .001 * (1. + t)) return t; t += d; if (t > 80.) break; } return -1.; }
float marchLite(vec3 ro, vec3 rd){ float t = .05;
  for (int i = 0; i < 56; i++){ float d = map(ro + rd * t); if (d < .004 * (1. + t)) return t; t += d; if (t > 60.) break; } return -1.; }
float shadow(vec3 p, vec3 l){ float r = 1., t = .03;
  for (int i = 0; i < 40; i++){ float h = map(p + l * t); if (h < .001) return 0.; r = min(r, 10. * h / t); t += clamp(h, .02, .5); if (t > 24.) break; }
  return clamp(r, 0., 1.); }
float occlusion(vec3 p, vec3 n){ float o = 0., s = 1.;
  for (int i = 1; i <= 5; i++){ float h = .07 * float(i); o += (h - map(p + n * h)) * s; s *= .62; }
  return clamp(1. - 2. * o, 0., 1.); }
/* A film-like curve: bright areas roll off instead of clipping, shadows lean cool, lights lean warm. */
vec3 tone(vec3 c){ c *= EXPOSE; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  float l = dot(c, vec3(.3, .6, .1)); return clamp(c + GRADE * (vec3(-.012, .0, .022) * (1. - l) + vec3(.02, .008, -.016) * l), 0., 1.); }
/* Sun, sky light from above, bounce from below, a highlight and a sheen at glancing angles. */
vec3 lit(vec3 p, vec3 n, vec3 rd, vec3 base, float gl, vec3 up, vec3 down, vec3 mirror){
  vec3 l = normalize(SUN); float ao = occlusion(p, n), sh = shadow(p + n * .02, l), dif = max(dot(n, l), 0.) * sh;
  vec3 sun = vec3(1., .95, .86) * 1.5;
  vec3 c = base * (sun * dif + mix(down, up, n.y * .5 + .5) * .62 * ao);
  vec3 h = normalize(l - rd);
  c += sun * pow(max(dot(n, h), 0.), mix(10., 180., gl)) * sh * (.05 + gl);
  return c + mirror * pow(1. - max(dot(n, -rd), 0.), 5.) * (.05 + .55 * gl) * ao + emit(p);
}
`;

const GL_LOOKS = {
  /* page is the page colour, light the default surface colour, dark1 the floor in dark mode. */
  matte: `
vec3 surface(vec3 p, vec3 rd){ vec3 n = normalAt(p);
  vec3 up = DARK > .5 ? vec3(.5, .56, .66) : vec3(.9, .94, 1.), down = DARK > .5 ? C1 * 1.5 + .03 : BG * .8;
  return tone(lit(p, n, rd, paint(p, n), gloss(p), up, down, up)); }
vec3 shade(vec3 ro, vec3 rd, vec2 px){
  float near, t = march(ro, rd, near), tf = rd.y < -.0001 ? (FLOORY - ro.y) / rd.y : -1.;
  vec3 l = normalize(SUN), col = BG; float cover = 0.;
  if (t > 0. && (tf < 0. || t < tf)) { col = mix(surface(ro + rd * t, rd), BG, 1. - exp(-FOG * t * t)); cover = 1.; }
  else if (tf > 0.) {
    vec3 p = ro + rd * tf, up = vec3(0., 1., 0.); float s = shadow(p + up * .02, l), ao = occlusion(p, up);
    if (DARK > .5) {
      vec3 c = tone(C1 * (vec3(1.4, 1.32, 1.2) * l.y * s + vec3(.3, .34, .4) * ao));
      vec3 rr = reflect(rd, up); float t2 = marchLite(p + up * .03, rr);
      if (t2 > 0.) c = mix(c, surface(p + up * .03 + rr * t2, rr), (.1 + .5 * pow(1. - max(-rd.y, 0.), 3.)) * exp(-.25 * t2));
      col = mix(c, BG, 1. - exp(-FOG * tf * tf)); cover = 1.;
    } else { cover = (1. - s * (.4 + .6 * ao)) * exp(-.004 * tf * tf); col = mix(BG, BG * vec3(.5, .55, .66), cover * .5); }
  }
  if (DARK > .5) { vec2 v = px / R - .5; col *= 1. - VIGNETTE * dot(v, v);
    float e = smoothstep(.7, 1., max(abs(v.x), abs(v.y)) * 2.) * EDGE; col = mix(col, BG, e); cover *= 1. - e; }
  return col + (hash(px + fract(T) * 91.7) - .5) * GRAIN * cover;
}`,
  /* dark1 is the dark of the studio flags that streak the reflections. SOFT 0 is hard chrome, 1 is frosted. */
  glass: `
vec3 env(vec3 d){ float a = atan(d.z, d.x), y = d.y, w = mix(.012, .3, SOFT), v = 1.;
  v -= .95 * (1. - smoothstep(.1, .1 + w, abs(y + .08 + .13 * sin(a * 2. + .5))));
  v -= .85 * (1. - smoothstep(.14, .14 + w, abs(sin(a * 1.5 + .7)))) * smoothstep(-.25, .45, y);
  v -= .5 * (1. - smoothstep(.05, .05 + w, abs(y - .62)));
  return mix(C1, vec3(1.), clamp(v, 0., 1.)) * (.84 + .16 * smoothstep(-1., 1., y)); }
vec3 film(float x){ return .5 + .5 * cos(6.2832 * (x + vec3(0., .33, .67))); }
vec3 shade(vec3 ro, vec3 rd, vec2 px){
  float near, t = march(ro, rd, near);
  if (t < 0.) return mix(mix(BG, C1, .3), BG, smoothstep(0., 3. / R.y, near));
  vec3 p = ro + rd * t, n = normalAt(p);
  float f = pow(1. - max(dot(n, -rd), 0.), 3.);
  vec3 inner = vec3(env(refract(rd, n, .66)).r, env(refract(rd, n, .7)).g, env(refract(rd, n, .74)).b);
  vec3 col = mix(inner, env(reflect(rd, n)), .4 + .55 * f);
  float lum = dot(col, vec3(.3, .6, .1));
  col = mix(col, col * (.55 + .9 * film(dot(n, normalize(vec3(.4, .6, .3))) * .7 + f + .55)), IRI * .5 * (1. - abs(lum * 2. - 1.)));
  col += vec3(1.) * pow(max(dot(reflect(rd, n), normalize(SUN)), 0.), 60.) * .5;
  return clamp(col, 0., 1.) + (hash(px + fract(T) * 91.7) - .5) * GRAIN;
}`,
  /* dark1 is deep water, page the haze at the horizon, sky the sky overhead, light the default surface colour. */
  sea: `
float seaH(vec2 p){ float t = T * .5, h = 0.;
  h += .32 * sin(dot(p, vec2(.33, .21)) + t) + .18 * sin(dot(p, vec2(-.19, .47)) * 1.6 + t * 1.3);
  h += .34 * (fbm(p * .42 + t * .12) - .5) + .1 * (fbm(p * 1.8 - t * .25) - .5);
  return h * CHOP; }
vec3 sky(vec3 d){ float y = max(d.y, 0.);
  vec3 c = mix(BG, SKY, pow(y, .55));
  float cl = smoothstep(.5, .78, fbm(d.xz / (y + .12) * .9 + T * .01)); c = mix(c, vec3(1.), cl * .55 * smoothstep(0., .12, y));
  return c + vec3(1., .95, .85) * pow(max(dot(d, normalize(SUN)), 0.), 90.) * .5; }
vec3 surface(vec3 p, vec3 rd, float t){ vec3 n = normalAt(p);
  vec3 c = tone(lit(p, n, rd, paint(p, n), gloss(p), mix(BG, SKY, .6) * 1.1, C1 * 1.3, sky(reflect(rd, n))));
  return mix(c, BG, 1. - exp(-HAZE * t * t)); }
vec3 shade(vec3 ro, vec3 rd, vec2 px){
  vec3 l = normalize(SUN), col; float near, to = march(ro, rd, near);
  if (rd.y > -.002 && to < 0.) col = sky(rd);
  else {
    float t = max((ro.y - .6 * CHOP) / max(-rd.y, .0001), 0.);
    for (int i = 0; i < 56; i++){ vec3 q = ro + rd * t; float d = q.y - seaH(q.xz); if (d < .004 * t) break; t += d * .7; }
    if (to > 0. && (to < t || rd.y > -.002)) col = surface(ro + rd * to, rd, to);
    else {
      vec3 p = ro + rd * t; float e = .03 + t * .006;
      vec3 n = normalize(vec3(seaH(p.xz - vec2(e, 0.)) - seaH(p.xz + vec2(e, 0.)), 2. * e, seaH(p.xz - vec2(0., e)) - seaH(p.xz + vec2(0., e))));
      float fr = .03 + .97 * pow(1. - max(dot(n, -rd), 0.), 5.);
      vec3 rr = reflect(rd, normalize(mix(n, vec3(0., 1., 0.), .55))); float t2 = marchLite(p + vec3(0., .06, 0.), rr);
      vec3 mirror = t2 > 0. ? surface(p + rr * t2, rr, t2) * .8 : sky(reflect(rd, n));
      float crest = smoothstep(.05, .38, seaH(p.xz) / max(CHOP, .01));
      vec3 water = mix(C1 * (.5 + .6 * max(dot(n, l), 0.)) + C1 * vec3(.1, .45, .4) * crest * .16, mirror, fr * .85);
      water += vec3(1., .96, .88) * pow(max(dot(reflect(rd, n), l), 0.), 240.) * 1.6;
      float wash = smoothstep(.9, .1, map(p)) * smoothstep(.35, .7, fbm(p.xz * 2.2 + T * .2));
      water = mix(water, vec3(.94), max(smoothstep(.7, .86, fbm(p.xz * 1.3 + T * .1)) * crest * .3, wash * .85));
      water *= .6 + .4 * shadow(p + vec3(0., .05, 0.), l);
      col = mix(tone(water), BG, 1. - exp(-HAZE * t * t));
    }
  }
  vec2 v = px / R - .5; col *= 1. - VIGNETTE * dot(v, v);
  return col + (hash(px + fract(T) * 91.7) - .5) * GRAIN;
}`,
};

function stage(canvas, o = {}) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return null;
  const look = o.look || 'matte';
  const num = (v, d) => { v = v ?? d; return Number.isInteger(v) ? v + '.' : String(v); };
  const hex = (h, d) => { h = h || d; return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };
  const colours = src => src && src.replace(/hex\(0x([0-9a-fA-F]{6})\)/g, (_, h) => `vec3(${[0, 2, 4].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(4)).join(', ')})`);
  for (const k of ['map', 'paint', 'gloss', 'emit']) o[k] = colours(o[k]);
  const frag = `precision highp float;
uniform vec2 R; uniform float T, ZOOM; uniform vec3 EYE, AT, SUN, BG, C1, C2, SKY;
const float FLOORY = ${num(o.floor, 0)}; const float DARK = ${o.dark ? '1.' : '0.'}; const float FOG = ${num(o.fog, 0.0015)};
const float GRAIN = ${num(o.grain, 0.03)}; const float IRI = ${num(o.iridescence, 0.6)}; const float CHOP = ${num(o.chop, 1)}; const float HAZE = ${num(o.haze, 0.00012)};
const float EDGE = ${num(o.edge, 0)}; const float EXPOSE = ${num(o.exposure, 1)}; const float GRADE = ${num(o.grade, 1)}; const float VIGNETTE = ${num(o.vignette, 0.5)}; const float SOFT = ${num(o.soft, 0.3)};
${GL_LIB}
${o.map || 'float map(vec3 p){ return 1e9; }'}
${o.paint || 'vec3 paint(vec3 p, vec3 n){ return C2; }'}
${o.gloss || `float gloss(vec3 p){ return ${num(o.shine, 0.25)}; }`}
${o.emit || 'vec3 emit(vec3 p){ return vec3(0.); }'}
${GL_COMMON}
${GL_LOOKS[look]}
void main(){
  vec2 uv = (gl_FragCoord.xy * 2. - R) / R.y;
  vec3 f = normalize(AT - EYE), r = normalize(cross(f, vec3(0., 1., 0.))), u = cross(r, f);
  vec3 c = clamp(shade(EYE, normalize(f * ZOOM + r * uv.x + u * uv.y), gl_FragCoord.xy), 0., 1.);
  gl_FragColor = vec4(${o.mono ? 'vec3(dot(c, vec3(.3, .6, .1)))' : 'c'}, 1.);
}`;
  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(prog, n);
  const defaults = { matte: ['#ffffff', '#0b0c0e', '#d9d9d6'], glass: ['#fafafa', '#101a30', '#ffffff'], sea: ['#b9cfe0', '#0c3a63', '#dfe4e8'] }[look];
  gl.uniform3fv(U('BG'), hex(o.page, defaults[0])); gl.uniform3fv(U('C1'), hex(o.dark1, defaults[1])); gl.uniform3fv(U('C2'), hex(o.light, defaults[2]));
  gl.uniform3fv(U('SKY'), hex(o.sky, '#3f7fc4'));
  gl.uniform3fv(U('EYE'), o.eye || [3, 2.2, 6]); gl.uniform3fv(U('AT'), o.at || [0, 0.8, 0]); gl.uniform3fv(U('SUN'), o.sun || [-0.6, 0.9, 0.5]);
  gl.uniform1f(U('ZOOM'), o.zoom || 2);
  const quality = o.quality || 0.8, still = o.still || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0, visible = true, t0 = performance.now();
  function size() { const s = Math.min(window.devicePixelRatio || 1, 1.5) * quality;
    const w = Math.max(2, Math.round(canvas.clientWidth * s)), h = Math.max(2, Math.round(canvas.clientHeight * s));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } gl.viewport(0, 0, w, h); gl.uniform2f(U('R'), w, h); }
  function frame() { size(); gl.uniform1f(U('T'), still ? (o.time || 0) : (performance.now() - t0) / 1000 + (o.time || 0));
    gl.drawArrays(gl.TRIANGLES, 0, 3); if (!still && visible) raf = requestAnimationFrame(frame); }
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; cancelAnimationFrame(raf); if (visible) frame(); });
  io.observe(canvas); addEventListener('resize', () => { if (still) frame(); });
  frame();
  return { stop() { cancelAnimationFrame(raf); io.disconnect(); } };
}
