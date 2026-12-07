# Pixel scene

A small scene drawn on a canvas a quarter of the display size and scaled up with hard pixels. onecli.sh (a harbour with a vault) and the clouds on trydock.ai work this way.

It suits developer tools with a sense of play, games, hobby and community products, and products whose story is a place. It is one world of five and not the default: check `../worlds.md` before settling on it.

## The low-resolution canvas

```html
<canvas id="scene" role="img" aria-label="Describe the scene in a sentence."></canvas>
<style>canvas { display: block; width: 100%; image-rendering: pixelated; }</style>
<script>
const canvas = document.getElementById('scene'), g = canvas.getContext('2d');
const H = 92;                                   // scene height in art pixels
function size() {
  const scale = innerWidth < 700 ? 3 : 4;        // one art pixel = 3 or 4 screen pixels
  canvas.width = Math.ceil(canvas.clientWidth / scale);
  canvas.height = H;
  canvas.style.height = H * scale + 'px';
}
const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
</script>
```

Work in whole art pixels only. Never rotate, never anti-alias, never draw a curve with `arc`: build circles from a distance test per pixel. Position things relative to the canvas width so the scene re-composes on a phone, and redraw on resize.

## A palette of five or six

Take the page colour and make two darker and two lighter steps of it, plus cream and the one accent. Everything in the scene uses only these. Silhouettes one step from the background read as distance; the accent is for light sources only.

## Drawing things

Large shapes are rectangles. Small things are sprites written as strings, one character per pixel:

```js
function sprite(rows, x, y, pal) {
  rows.forEach((row, j) => [...row].forEach((ch, i) => pal[ch] && R(x + i, y + j, 1, 1, pal[ch])));
}
sprite(['.aa.', 'a..a', 'a..a', '.aa.'], 10, 10, { a: '#ffb84d' });
```

The same function draws 12×12 icons onto small canvases (`width="12" height="12"`, shown at 60px) so the icons belong to the scene. A 3×5 pixel alphabet, written the same way, puts a name on a sign.

Put in the two or three details that only this product would have. They are what people notice.

## Ordered dither

One 4×4 matrix gives soft transitions with hard pixels: sky glow toward the horizon, light pooling around a lamp, the edge where one page colour becomes the next.

```js
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
// draw a pixel when the matrix value is under the density you want there (0..1)
const on = (x, y, density) => BAYER[y & 3][x & 3] / 16 < density;

// a dithered edge between two page colours: a 14-row canvas placed between the sections
for (let y = 0; y < 14; y++) for (let x = 0; x < w; x++) if (on(x, y, (y + 0.5) / 14)) R(x, y, 1, 1, nextColour);

// a glow of radius r
for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
  const d = Math.hypot(x, y) / r;
  if (d < 1 && on(cx + x, cy + y, (1 - d) * 0.75)) R(cx + x, cy + y, 1, 1, glowColour);
}
```

## Water and reflection

Draw everything that stands on the ground onto a second, off-screen canvas, copy it to the scene, then mirror it into the water one row at a time, skipping rows and nudging each sideways:

```js
for (let r = 0; r < waterRows; r++) {
  if (r % 3 === 2) continue;                                   // broken lines
  const wob = Math.round(Math.sin(r * 0.9 + tick * 0.6) * (1 + r / 8));
  g.globalAlpha = Math.max(0.12, 0.6 - r * 0.028);
  g.drawImage(land, 0, ground - 2 - Math.round(r * 1.5), W, 1, wob, ground + 3 + r, W, 1);
}
g.globalAlpha = 1;
```

Under each light source add a broken vertical streak in the accent colour. Scatter a few short horizontal dashes for ripples.

## A photograph in this world

If the user supplies a photograph, print it through a screen so it joins the page: `fromImage()` and `bayer()` in `assets/tone.js`, with a cell of 4px to match the art pixels.

## Motion

Step, do not glide: redraw every 400ms or so with an integer `tick`. Stars blink, water shifts, a boat rises one pixel, a light flickers, one product detail moves (a slip printing). Seed the random numbers so nothing jumps between frames. With `prefers-reduced-motion`, draw once and stop.

## Type that belongs to it

The headline is either the quiet text face (the default) or, in this world only, a pixel display face (Pixelify Sans, Silkscreen, Tiny5, Micro 5, DotGothic16 on Google Fonts) with a hard `text-shadow: 4px 4px 0` in the darkest palette step. Either way, use a monospace for anything that is data. Body text stays in an ordinary sans at regular weight so the page is still easy to read.

## Where it goes wrong

- Too many small things. One large central subject reads better than a busy street; make the main object at least a fifth of the canvas width.
- Mixed pixel sizes. The scene, the section edges and any other large drawing share one scale (×4, or ×3 on phones). Small icons are the one exception: a 12×12 icon shown at 48 or 60px.
- A scene that only works at one width. On desktop the scene can sit beside or behind the copy; under about 700px put it below the copy at full width and draw the main object larger, or the figure that carries the idea shrinks to a few pixels.
- Smooth things next to it: a rounded card, a blurred shadow or a gradient beside pixel art breaks it at once.
- Text over the busy part of the scene. Keep the copy in the calm sky and let the scene own the bottom of the screen.
