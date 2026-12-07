/* Line drawings made by arithmetic: ridges, contours, wireframes, measured drawings.
   Copy the functions you need into the page; do not link to this file.
   See references/worlds/line.md for how to use them. */

/* Size a canvas for sharp drawing. Draw in CSS pixels afterwards. */
function fit(canvas, cssHeight) {
  const dpr = window.devicePixelRatio || 1, W = canvas.clientWidth;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(cssHeight * dpr);
  canvas.style.height = cssHeight + 'px';
  const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, W, H: cssHeight };
}

/* Smooth seeded noise. n = noise(7); n(x, y) returns 0 to about 0.95. Same seed, same picture. */
function noise(seed = 1) {
  const hash = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const s = t => t * t * (3 - 2 * t);
  const v = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = s(x - xi), fy = s(y - yi);
    return (hash(xi, yi) * (1 - fx) + hash(xi + 1, yi) * fx) * (1 - fy) + (hash(xi, yi + 1) * (1 - fx) + hash(xi + 1, yi + 1) * fx) * fy; };
  return (x, y, oct = 4) => { let a = 0, amp = 0.5, f = 1; for (let i = 0; i < oct; i++) { a += v(x * f, y * f) * amp; f *= 2; amp *= 0.5; } return a; };
}

/* Ridges: a surface drawn as rows of lines, nearer rows hiding farther ones.
   field(x, y) takes 0..1 across and 0 (far) .. 1 (near), returns a height 0..1.
   o: ink, paper (the page colour, used to hide what is behind), rows, lift (px), top (0..1). */
function ridges(g, W, H, field, o = {}) {
  const rows = o.rows || 44, lift = o.lift || 90, top = o.top ?? 0.3;
  g.lineWidth = o.weight || 1; g.strokeStyle = o.ink; g.fillStyle = o.paper; g.lineJoin = 'round';
  for (let r = 0; r < rows; r++) {
    const base = H * top + (r / (rows - 1)) * H * (1 - top - 0.04), pts = [];
    for (let x = 0; x <= W; x += 3) pts.push([x, base - field(x / W, r / rows) * lift]);
    g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fill();
    g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
  }
}

/* Contours: the lines of equal height on a field, as on a survey map.
   field(x, y) takes 0..1 both ways. Set g.strokeStyle and g.lineWidth first.
   Call once for all levels in a thin line, then again for every fifth in a heavier one. */
function contours(g, W, H, field, levels, step = 5) {
  const cols = Math.ceil(W / step) + 1, rows = Math.ceil(H / step) + 1, v = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) v[j * cols + i] = field(i * step / W, j * step / H);
  const cut = (a, b, l) => (l - a) / (b - a);
  for (const l of levels) {
    g.beginPath();
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = v[j * cols + i], b = v[j * cols + i + 1], c = v[(j + 1) * cols + i + 1], d = v[(j + 1) * cols + i], p = [];
      if ((a < l) !== (b < l)) p.push(i + cut(a, b, l), j);
      if ((b < l) !== (c < l)) p.push(i + 1, j + cut(b, c, l));
      if ((d < l) !== (c < l)) p.push(i + cut(d, c, l), j + 1);
      if ((a < l) !== (d < l)) p.push(i, j + cut(a, d, l));
      for (let k = 0; k + 3 < p.length; k += 4) { g.moveTo(p[k] * step, p[k + 1] * step); g.lineTo(p[k + 2] * step, p[k + 3] * step); }
    }
    g.stroke();
  }
}

/* Wireframe: points in space joined by edges, seen in perspective.
   pts are [x, y, z] with the object about 1 unit in radius; edges are pairs of indexes.
   o: ry (turn, radians), rx (tilt), scale (px per unit), dist, ink, inkFar (a quieter ink
   for the far side), cx and cy (centre, defaults to the middle). */
function wire(g, W, H, pts, edges, o = {}) {
  const ry = o.ry || 0, rx = o.rx ?? 0.35, scale = o.scale || 120, dist = o.dist || 5, cx = o.cx ?? W / 2, cy = o.cy ?? H / 2;
  const P = pts.map(([x, y, z]) => {
    [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
    [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
    const k = dist / (dist + z); return [cx + x * k * scale, cy - y * k * scale, z];
  });
  for (const far of [true, false]) {
    g.strokeStyle = far ? (o.inkFar || o.ink) : o.ink; g.beginPath();
    for (const [a, b] of edges) if (((P[a][2] + P[b][2]) / 2 > 0) === far) { g.moveTo(P[a][0], P[a][1]); g.lineTo(P[b][0], P[b][1]); }
    g.stroke();
  }
}
/* Two ready meshes. Build others the same way: list the corners, then the pairs to join. */
function globeMesh(lat = 12, lon = 24) {
  const pts = [], edges = [];
  for (let i = 1; i < lat; i++) for (let j = 0; j < lon; j++) {
    const a = Math.PI * i / lat, b = 2 * Math.PI * j / lon, k = (i - 1) * lon + j;
    pts.push([Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]);
    edges.push([k, (i - 1) * lon + (j + 1) % lon]); if (i > 1) edges.push([k, k - lon]);
  }
  return { pts, edges };
}
function boxMesh(a = 1, b = 1, c = 1, at = [0, 0, 0]) {
  const pts = [], edges = [];
  for (let i = 0; i < 8; i++) pts.push([at[0] + (i & 1 ? a : -a), at[1] + (i & 2 ? b : -b), at[2] + (i & 4 ? c : -c)]);
  for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) edges.push([i, i | bit]);
  return { pts, edges };
}
/* Put several meshes in one drawing. */
function joinMeshes(...meshes) {
  const pts = [], edges = [];
  for (const m of meshes) { const o = pts.length; pts.push(...m.pts); edges.push(...m.edges.map(([a, b]) => [a + o, b + o])); }
  return { pts, edges };
}

/* Measured drawings are plain SVG. el() adds an element; dimension() draws a
   run with end ticks and a label, either horizontal (y1 === y2) or vertical. */
const SVG_NS = 'http://www.w3.org/2000/svg';
function el(parent, tag, attrs = {}, text) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  parent.appendChild(e); return e;
}
function dimension(svg, x1, y1, x2, y2, label, off = 18, font = 'ui-monospace, monospace') {
  const horiz = y1 === y2, g = el(svg, 'g', { stroke: 'currentColor', 'stroke-width': 1, fill: 'none' });
  const ox = horiz ? 0 : off, oy = horiz ? off : 0;
  el(g, 'line', { x1: x1 + ox, y1: y1 + oy, x2: x2 + ox, y2: y2 + oy });
  for (const [x, y] of [[x1, y1], [x2, y2]])
    el(g, 'line', horiz ? { x1: x, y1: y + oy - 5, x2: x, y2: y + oy + 5 } : { x1: x + ox - 5, y1: y, x2: x + ox + 5, y2: y });
  el(svg, 'text', { x: (x1 + x2) / 2 + ox + (horiz ? 0 : 8), y: (y1 + y2) / 2 + oy + (horiz ? 16 : 4),
    'text-anchor': horiz ? 'middle' : 'start', fill: 'currentColor', 'font-family': font, 'font-size': 11 }, label);
}
