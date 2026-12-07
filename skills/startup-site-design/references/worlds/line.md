# Line drawing

Hairlines in one ink and one weight, placed by arithmetic rather than by hand. experientiallabs.ai runs hairline rules the full height of its page like a ledger; survey maps, plotter drawings and engineering sheets are the wider family.

All the code is in `assets/line.js`, tested. Copy the functions you use into the page.

## Four drawings

**Ridges.** A surface drawn as rows of lines from back to front, each row hiding what is behind it. Give `ridges()` a `field(x, y)` that returns a height. Good for terrain, signal, load over time, anything with peaks.

```js
const { g, W, H } = fit(canvas, 460), n = noise(7);
// shape the surface so it means something: one peak where the story is, quiet elsewhere
const field = (x, y) => n(x * 5, y * 6) * (0.18 + Math.exp(-((x - 0.6) ** 2) / 0.05) * Math.sin(Math.PI * y));
ridges(g, W, H, field, { ink: '#111', paper: '#fff', rows: 46, lift: 150, top: 0.4 });
```

`paper` must be the page colour: it is what hides the far rows.

**Contours.** Lines of equal height, as on a survey map. Draw all levels thin, then every fourth or fifth a little heavier.

```js
g.strokeStyle = '#7a4a22'; g.lineWidth = 1;
contours(g, W, H, field, Array.from({ length: 14 }, (_, i) => 0.2 + i * 0.045));
g.lineWidth = 1.8; contours(g, W, H, field, [0.335, 0.56]);
```

Contours work full width behind the copy if the ink is kept close to the page colour.

**Wireframe.** Corners joined by edges, seen in perspective, the far side in a quieter ink. `globeMesh()` and `boxMesh()` are starting points; build the subject by listing its corners and the pairs to join, and combine parts with `joinMeshes()`. A satellite is a box, two flat panels and a dish; a warehouse robot is a few boxes and wheels drawn as rings.

```js
const m = joinMeshes(boxMesh(0.5, 0.5, 0.5), boxMesh(1, 0.02, 0.4, [1.6, 0, 0]), boxMesh(1, 0.02, 0.4, [-1.6, 0, 0]));
let a = 0;
(function frame() {
  g.clearRect(0, 0, W, H); g.lineWidth = 1;
  wire(g, W, H, m.pts, m.edges, { ry: a, rx: 0.35, scale: 110, ink: '#111', inkFar: '#bbb' });
  a += 0.003; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) requestAnimationFrame(frame);
})();
```

**Measured drawing.** A flat front or side view in SVG with dimension lines, leader lines and labels in a monospace, like an engineering sheet. Draw the product, or the thing it works on, from rectangles, circles and straight lines; `dimension()` adds a run with end ticks and a label. Use real measurements and names, or mark them as placeholders. This is the easiest of the four to make specific, because every label is a fact about the product.

```js
const g = el(svg, 'g', { stroke: 'currentColor', 'stroke-width': 1, fill: 'none' });
el(g, 'rect', { x: 150, y: 40, width: 300, height: 170 });
dimension(svg, 150, 222, 450, 222, '600 mm', 14);
```

Set `vector-effect="non-scaling-stroke"` on the group if the SVG scales, so lines stay one pixel.

## Make the drawing mean something

Noise alone is wallpaper. Shape it: put the peak where the product's story is, cut a coastline, lay a route across it. Better still, draw real numbers if the user has them (a week of load, the shape of their catchment, the plan of their device).

Then mark the product's own point in the accent colour: one contour, one route, one corner, one dimension. That single coloured line is the only accent the page needs.

Labels belong to the drawing. Small monospace, 11 or 12px, set beside what they name: a height, a coordinate, a part number.

## Carrying it through the page

- **Rules.** Hairlines in the same ink run through the page: column edges, table rows, a margin line the full height. This is what makes the interface and the picture one thing.
- **Small pictures.** Line drawings in the same weight, 80 to 160px: a part, a cross-section, a detail of the main drawing enlarged with its own label.
- **Section edges.** A single contour or ridge line across the full width.
- **Motion.** A wireframe turns slowly. Ridges can drift (add a slow offset to the noise's `y`). Contours stay still.

## Where it goes wrong

- A bare globe, an empty grid floor, or plain hills. These are the stock parts of this technique. Draw the product's subject.
- More than one line weight beyond the "every fifth contour" rule, or filled shapes. It stops being a drawing.
- Glowing or coloured-neon lines on black. One flat ink.
- Lines too dark behind text. Behind copy, keep the ink within a few steps of the page colour and leave the copy a calm area.
- Too many levels or rows on a phone. Halve them under 700px.
