/* Real 3D in the browser: you describe a shape, this lights and renders it on the GPU.
   Copy this file's contents into the page; do not link to it.
   See references/worlds/render.md for how to use it.

   stage(canvas, { look, map, ... }) starts drawing and returns { stop() }, or null without WebGL.

   look  'matte'  a solid form, photographed in soft light, on the page colour or in the dark
         'glass'  a polished iridescent form floating on the page colour
         'sea'    open water to the horizon under a sky, seen from the air, with your forms on it
   map   GLSL source for `float map(vec3 p)`: the distance from p to the nearest surface.
         y is up. Helpers: sdSphere, sdBox, sdRound, sdTorus, sdCyl, sdCapsule, smin, rot,
         noise, fbm, and T (seconds, for slow movement). */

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
`;

const GL_COMMON = `
vec3 normalAt(vec3 p){ vec2 e = vec2(.0015, 0.);
  return normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx))); }
float march(vec3 ro, vec3 rd, out float near){ float t = 0.; near = 1e9;
  for (int i = 0; i < 120; i++){ float d = map(ro + rd * t); near = min(near, d / max(t, .001));
    if (d < .001 * (1. + t)) return t; t += d; if (t > 80.) break; } return -1.; }
float shadow(vec3 p, vec3 l){ float r = 1., t = .03;
  for (int i = 0; i < 40; i++){ float h = map(p + l * t); if (h < .001) return 0.; r = min(r, 10. * h / t); t += clamp(h, .02, .5); if (t > 24.) break; }
  return clamp(r, 0., 1.); }
float occlusion(vec3 p, vec3 n){ float o = 0., s = 1.;
  for (int i = 1; i <= 5; i++){ float h = .07 * float(i); o += (h - map(p + n * h)) * s; s *= .62; }
  return clamp(1. - 2. * o, 0., 1.); }
`;

const GL_LOOKS = {
  /* C1 is the darkest tone, C2 the lightest. On a light page the floor only catches the shadow. */
  matte: `
vec3 shade(vec3 ro, vec3 rd, vec2 px){
  float near, t = march(ro, rd, near), tf = rd.y < -.0001 ? (FLOORY - ro.y) / rd.y : -1.;
  vec3 l = normalize(SUN), col = BG;
  if (t > 0. && (tf < 0. || t < tf)) {
    vec3 p = ro + rd * t, n = normalAt(p);
    float ao = occlusion(p, n), dif = max(dot(n, l), 0.) * shadow(p + n * .02, l);
    float v = (.06 + .94 * dif) * (.4 + .6 * ao) + .14 * ao * (.5 + .5 * n.y);
    v += .18 * pow(max(dot(reflect(rd, n), l), 0.), 20.);
    col = mix(mix(C1, C2, clamp(v, 0., 1.)), BG, 1. - exp(-FOG * t * t));
  } else if (tf > 0.) {
    vec3 p = ro + rd * tf; float s = shadow(p + vec3(0., .02, 0.), l), ao = occlusion(p, vec3(0., 1., 0.)), fade = exp(-FOG * tf * tf);
    if (DARK > .5) col = mix(BG, mix(C1, C2, (.05 + .5 * l.y * s) * (.4 + .6 * ao)), fade);
    else col = mix(BG, C1, (1. - s * (.45 + .55 * ao)) * .4 * exp(-.004 * tf * tf));
  }
  return col + (hash(px + fract(T) * 91.7) - .5) * GRAIN;
}`,
  /* C1 is the dark that streaks the reflections. IRI sets how much colour plays across the surface. */
  glass: `
vec3 env(vec3 d){
  float s = .5 + .5 * sin(d.x * 2.1 + d.y * 3.4 + d.z * 1.2 + .6), s2 = .5 + .5 * sin(d.y * 5.2 - d.x * 1.4 + 2.);
  float dark = smoothstep(.3, .78, s) * (.45 + .55 * s2);
  return mix(vec3(.98), C1, dark); }
vec3 film(float x){ return .5 + .5 * cos(6.2832 * (x + vec3(0., .33, .67))); }
vec3 shade(vec3 ro, vec3 rd, vec2 px){
  float near, t = march(ro, rd, near);
  if (t < 0.) return mix(mix(BG, C1, .25), BG, smoothstep(0., 3. / R.y, near));
  vec3 p = ro + rd * t, n = normalAt(p);
  float f = pow(1. - max(dot(n, -rd), 0.), 3.);
  vec3 refl = env(reflect(rd, n)), inner = env(refract(rd, n, .7).zyx);
  vec3 col = mix(inner, refl, .45 + .5 * f);
  float lum = dot(col, vec3(.3, .6, .1));
  vec3 tint = film(dot(n, normalize(vec3(.4, .6, .3))) * .6 + f * .8 + .55);
  col = mix(col, mix(col, tint, .6), IRI * .32 * (1. - lum) + IRI * .08);
  col = mix(col, vec3(1.), .3 * f * f);
  return col + (hash(px + fract(T) * 91.7) - .5) * GRAIN;
}`,
  /* C1 is deep water, C2 the colour of your forms, BG the haze at the horizon, SKY the sky overhead. */
  sea: `
float seaH(vec2 p){ float t = T * .5, h = 0.;
  h += .32 * sin(dot(p, vec2(.33, .21)) + t) + .18 * sin(dot(p, vec2(-.19, .47)) * 1.6 + t * 1.3);
  h += .34 * (fbm(p * .42 + t * .12) - .5) + .1 * (fbm(p * 1.8 - t * .25) - .5);
  return h * CHOP; }
vec3 sky(vec3 d){ float y = max(d.y, 0.);
  vec3 c = mix(BG, SKY, pow(y, .55));
  float cl = smoothstep(.5, .78, fbm(d.xz / (y + .12) * .9 + T * .01)); c = mix(c, vec3(1.), cl * .55 * smoothstep(0., .12, y));
  return c + vec3(1., .95, .85) * pow(max(dot(d, normalize(SUN)), 0.), 90.) * .5; }
vec3 shade(vec3 ro, vec3 rd, vec2 px){
  vec3 l = normalize(SUN); float near, to = march(ro, rd, near);
  if (rd.y > -.002 && to < 0.) return sky(rd);
  float t = max((ro.y - .6 * CHOP) / max(-rd.y, .0001), 0.);
  for (int i = 0; i < 56; i++){ vec3 q = ro + rd * t; float d = q.y - seaH(q.xz); if (d < .004 * t) break; t += d * .7; }
  if (to > 0. && (to < t || rd.y > -.002)) {
    vec3 p = ro + rd * to, n = normalAt(p);
    float v = .28 + .72 * max(dot(n, l), 0.) * shadow(p + n * .03, l);
    vec3 c = C2 * v * (.55 + .45 * occlusion(p, n));
    return mix(c, BG, 1. - exp(-HAZE * to * to));
  }
  vec3 p = ro + rd * t; float e = .03 + t * .006;
  vec3 n = normalize(vec3(seaH(p.xz - vec2(e, 0.)) - seaH(p.xz + vec2(e, 0.)), 2. * e, seaH(p.xz - vec2(0., e)) - seaH(p.xz + vec2(0., e))));
  float fr = .03 + .97 * pow(1. - max(dot(n, -rd), 0.), 5.);
  vec3 water = mix(C1 * (.55 + .6 * max(dot(n, l), 0.)), sky(reflect(rd, n)), fr * .8);
  water += vec3(1., .96, .88) * pow(max(dot(reflect(rd, n), l), 0.), 240.) * 1.6;
  water = mix(water, vec3(.95), smoothstep(.62, .8, fbm(p.xz * 1.3 + T * .1)) * smoothstep(.1, .3, seaH(p.xz) / max(CHOP, .01)) * .5);
  water *= .62 + .38 * shadow(p + vec3(0., .05, 0.), l);
  return mix(water, BG, 1. - exp(-HAZE * t * t));
}`,
};

function stage(canvas, o = {}) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return null;
  const look = o.look || 'matte';
  const num = (v, d) => { v = v ?? d; return Number.isInteger(v) ? v + '.' : String(v); };
  const hex = (h, d) => { h = h || d; return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };
  const frag = `precision highp float;
uniform vec2 R; uniform float T, ZOOM; uniform vec3 EYE, AT, SUN, BG, C1, C2, SKY;
const float FLOORY = ${num(o.floor, 0)}; const float DARK = ${o.dark ? '1.' : '0.'}; const float FOG = ${num(o.fog, 0.0015)};
const float GRAIN = ${num(o.grain, 0.03)}; const float IRI = ${num(o.iridescence, 1)}; const float CHOP = ${num(o.chop, 1)}; const float HAZE = ${num(o.haze, 0.00012)};
${GL_LIB}
${o.map || 'float map(vec3 p){ return 1e9; }'}
${GL_COMMON}
${GL_LOOKS[look]}
void main(){
  vec2 uv = (gl_FragCoord.xy * 2. - R) / R.y;
  vec3 f = normalize(AT - EYE), r = normalize(cross(f, vec3(0., 1., 0.))), u = cross(r, f);
  gl_FragColor = vec4(clamp(shade(EYE, normalize(f * ZOOM + r * uv.x + u * uv.y), gl_FragCoord.xy), 0., 1.), 1.);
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
  const defaults = { matte: ['#ffffff', '#141414', '#f2f2f2'], glass: ['#fafafa', '#5d7fa8', '#ffffff'], sea: ['#b9cfe0', '#0c3a63', '#dfe4e8'] }[look];
  gl.uniform3fv(U('BG'), hex(o.page, defaults[0])); gl.uniform3fv(U('C1'), hex(o.dark1, defaults[1])); gl.uniform3fv(U('C2'), hex(o.light, defaults[2]));
  gl.uniform3fv(U('SKY'), hex(o.sky, '#3f7fc4'));
  gl.uniform3fv(U('EYE'), o.eye || [3, 2.2, 6]); gl.uniform3fv(U('AT'), o.at || [0, 0.8, 0]); gl.uniform3fv(U('SUN'), o.light3 || o.sun || [-0.6, 0.9, 0.5]);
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
