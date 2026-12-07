# Tone picture, printed

Make a picture in greys that nobody sees, then print it on the page in one ink through a screen. The hidden picture can be as soft as you like; the print is hard and flat. coarena.ai (a Colosseum in grey dots) and conifer.build (a dithered data hall, dot-matrix objects) work this way.

All the code is in `assets/tone.js`, tested. Copy the functions you use into the page.

## 1. Make the tone picture

A tone picture is an array of `w * h` numbers: 0 is full ink, 1 is bare page. Three ways to get one.

**Light a form.** Best when the subject is an object or a building. Describe it as a distance function built from a few solids, and `camera()` lights it with a soft shadow on the floor.

```js
// a water tower: four legs, cross braces, a tank, a shallow roof, a feed pipe
function waterTower(x, y, z) {
  const ax = Math.abs(x) - 0.55, az = Math.abs(z) - 0.55;          // mirroring turns one leg into four
  const legs = cyl(ax, y - 0.9, az, 0.06, 0.9);
  const braces = Math.min(box(x, y - 0.9, az, 0.55, 0.03, 0.03), box(ax, y - 0.9, z, 0.03, 0.03, 0.55));
  const tank = cyl(x, y - 2.4, z, 0.85, 0.6);
  const roof = Math.max(sphere(x, y - 2.6, z, 1), 3 - y);
  const pipe = cyl(x, y - 0.9, z, 0.08, 0.9);
  return Math.min(legs, braces, tank, roof, pipe);
}
const view = { eye: [4, 2.2, 7], at: [0, 1.75, 0], zoom: 3.4, light: [-0.6, 0.9, 0.5] };
const canvas = document.getElementById('scene');
function draw() {
  const { g, W, H } = fit(canvas, innerWidth < 700 ? 320 : 480);
  const cell = 5, w = Math.ceil(W / cell), h = Math.ceil(H / cell);
  dots(g, tones(w, h, camera(waterTower, view), W / H), w, h, cell, '#8a8a8a');
}
draw();
```

Building a subject:
- Five to fifteen solids. One main mass, then the details that make it this product's (the slit in the dome, the ladder, the antenna).
- Mirror with `Math.abs`: `Math.abs(x) - 0.55` in place of `x` puts one solid on both sides.
- Join with `Math.min`, cut with `Math.max(a, -b)`, soften a join with `blend`. Move a solid by subtracting its position from `x, y, z`. Turn it with `turn`. Repeat it along an axis with `x - s * Math.round(x / s)` (server racks, columns, windows).
- The floor is `y = 0` and is not part of the scene: on a light page it only catches the shadow, so the form stands on the page itself.
- Look from a little above and to one side (`eye` about 30 degrees round and up). Raise `zoom` until the subject fills two thirds of the picture's height. Light from the upper left.

**Paint it.** Best for scenes with depth: layered silhouettes that get paler with distance, a sun disc, fog, water. `paint(w, h, (g, w, h) => { ... })` gives you an ordinary 2D canvas context. Gradients and `g.filter = 'blur(2px)'` are fine here, because only the print is seen.

**Start from a photograph** the user supplied: `fromImage(img, w, h, 1.3)`. The last number raises contrast, which prints better.

## 2. Print it with one screen

| Screen | Looks like | Cell | Use for |
|---|---|---|---|
| `dots` | Halftone: round dots that grow in the shadows. Print in mid grey or one ink | 4 to 6px | Calm, serious pages on white |
| `matrix` | A board of small squares with gaps, larger where darker. Pale grey behind an interface, or tinted per column for small objects on a dark tile | 5 to 8px | The dot-monument and dark-photograph directions |
| `bayer` | A regular woven dither, hard squares | 2 or 3px | Technical pages, black and white |
| `atkinson` | Scattered grain with solid blacks, like an early Macintosh | 2 or 3px | Technical pages with more bite; photographs |
| `lineScreen` | Horizontal lines that swell in the shadows, like a banknote | cell 2, every 3 | Paper-coloured pages, one deep ink. `rest` of 0.5 rules the bare page too |
| `chars` | Characters, denser in the shadows | 6.6 by 11px | Dark or white pages with a monospace voice |

Choose one and use it for every picture on the page. The subject should span at least 60 cells, or it stops reading: lower the cell size or raise `zoom`.

For `chars`, the cells are not square: `w = Math.ceil(W / 6.6)`, `h = Math.ceil(H / 11)`, and pass `W / H` as the last argument of `tones` so the picture is not stretched.

## Light page or dark page

On a light page the ink is the shadow. On a dark page the ink is the light: make the camera with `dark: true` (the background is unlit and the floor holds a pool of light; `pool` sets its size, default 6), then `flip()` the tones before printing in a pale ink.

```js
bayer(g, flip(tones(w, h, camera(scene, { ...view, dark: true }), W / H)), w, h, 2, '#eee');
```

## Cost and motion

Lighting takes one ray per cell. Dots at 5px across a 1200 by 480 picture is about 23,000 rays and draws at once. Dither at 2px is about 144,000 and takes a noticeable fraction of a second: draw it once on load and again when the width changes, not on every resize event.

If the picture moves, move one thing slowly: turn the subject a few degrees with `turn` inside the scene function, or swing the light, and redraw a few times a second at most. Only do this with coarse screens (dots, characters). Still is fine.

## Carrying it through the page

- **Small pictures:** light two or three small objects from the product's world (one solid or two each) and print them with the same screen at the same cell size, 120 to 200px wide. They replace icons.
- **Section edges:** a strip whose tone runs from 1 to 0 down its height, printed with the same screen. `tones(w, 6, (px, py) => (py + 1) / 2)` gives the strip.
- **The end of the page:** the subject again from another angle, or closer.

## Where it goes wrong

- A subject that could be anyone's. A sphere, a torus, a stack of rounded blocks: these are the stock parts of this technique. Build the thing itself.
- The subject too small in the frame, or printed too coarse. Check the 60-cell rule.
- Two screens on one page.
- Ink too pale to see or too heavy to sit behind type. Grey dots around `#8a8a8a` on white work; a full black print wants room of its own, not text over it.
- Soft things beside it. A blurred shadow or a gradient next to a hard print breaks it.
