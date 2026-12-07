# Rendered 3D

A real three-dimensional scene drawn live on the graphics card: a polished glass form, a solid object photographed in soft light, or open sea under a sky. This is what stands in when a direction calls for footage, a photograph or a rendered object and the user has none. It is not CSS: the picture is computed for every pixel from a shape you describe.

All the code is in `assets/gl.js`, tested. Paste the whole file into the page, then call `stage()`.

## How it works

You write one small function in GLSL, `float map(vec3 p)`, which returns the distance from point `p` to the nearest surface of your subject. `y` is up. The file supplies the solids (`sdSphere`, `sdBox`, `sdRound`, `sdTorus`, `sdCyl`, `sdCapsule`), a soft join (`smin`), rotation (`rot`), `noise`, `fbm`, and `T`, the time in seconds.

- Join with `min(a, b)`, soften with `smin(a, b, 0.5)`, cut with `max(a, -b)`.
- Move a solid by subtracting its position: `sdBox(p - vec3(0., 1., 0.), vec3(1.))`.
- Mirror with `abs`: `p.x = abs(p.x) - 2.;` puts one solid on both sides.
- Repeat with `mod`: `p.z = mod(p.z + 1., 2.) - 1.;` repeats every 2 units.
- Turn with `p.xz *= rot(T * .15);`.
- GLSL wants decimal points on every number (`1.`, not `1`).

```html
<canvas id="scene" role="img" aria-label="Describe the picture." style="display:block;width:100%;height:560px"></canvas>
```

## Three looks

**`glass`**: a polished, iridescent form on the page colour. No floor. Make the form from two or three solids joined softly, wide rather than tall, and set the camera so the edge of the canvas crops it.

```js
stage(document.getElementById('scene'), { look: 'glass', page: '#fafafa', dark1: '#1b2740',
  eye: [0, 0.6, 6], at: [0, 1.3, 0], zoom: 2.3,
  map: `float map(vec3 p){ p.xy *= rot(.35); p.xz *= rot(T * .15);
    float a = sdTorus(p.xzy, 1.5, .62), b = sdSphere(p - vec3(.9, .2, .3), .95);
    return smin(a, b, .9) - .08 * sin(p.x * 2. + T * .4) * sin(p.y * 2.3); }` });
```

`page` must equal the page colour. `dark1` is the dark that streaks the reflections (a deep blue, plum or green). `iridescence` (default 1) sets how much colour plays across it.

**`matte`**: a solid subject in soft light with a real shadow. On a light page the floor only catches the shadow, so the object stands on the page like a product photograph. With `dark: true` the floor is lit and everything falls off into the page colour: use a near-black `page`, and `fog` between 0.002 and 0.006 for depth.

```js
stage(canvas, { look: 'matte', dark: true, page: '#050608', dark1: '#050608', light: '#e9e9e6', fog: 0.004, grain: 0.05,
  eye: [0, 1.7, 9], at: [0, 1.5, 0], zoom: 1.3, sun: [0.15, 1, 0.35],
  map: `float map(vec3 p){ vec3 q = p; q.x = abs(q.x) - 2.3; q.z = mod(q.z + 1.1, 2.2) - 1.1;   // two rows of cabinets, repeated into the distance
    return sdBox(q - vec3(0., 1.7, 0.), vec3(.75, 1.7, 1.)); }` });
```

`dark1` and `light` are the darkest and lightest tones of the subject. Keep them grey for a black-and-white picture, or give `light` a colour.

**`sea`**: open water to the horizon, seen from above, with moving swell, sun glitter, haze and soft cloud. Your `map` places structures on it; leave it out for empty sea.

```js
stage(canvas, { look: 'sea', eye: [0, 16, 38], at: [0, 0, 0], zoom: 1.5, sun: [-0.5, 0.55, -0.6],
  map: `float map(vec3 p){ vec3 q = p; q.x = abs(q.x) - 7.;                                      // two platforms and a bridge
    float deck = sdBox(q - vec3(0., 2.4, 0.), vec3(4.2, .5, 3.)), hall = sdBox(q - vec3(0., 4.2, 0.), vec3(3.6, 1.3, 2.5));
    vec3 l = q; l.x = abs(l.x) - 3.2; l.z = abs(l.z) - 2.2; float legs = sdCyl(l - vec3(0., .8, 0.), .45, 1.8);
    return min(min(deck, hall), min(legs, sdBox(p - vec3(0., 2.6, 0.), vec3(3., .12, .5)))); }` });
```

`dark1` is the deep-water colour, `light` the colour of your structures, `page` the haze at the horizon, `sky` the sky overhead, `chop` the wave height (0.5 calm, 1.5 rough).

## Options for every look

Rays stop 80 units from the camera, so keep the scene within that. A scene has one structure colour (`light`); for a second, edit the look's shader in your pasted copy. `eye` and `at` (camera position and target), `zoom` (higher is closer), `sun` (direction to the light), `grain` (film grain, default 0.03), `quality` (default 0.8; lower it to 0.6 for a full-screen canvas on slow machines), `still: true` (draw once), `time` (starting time, useful to choose a frame).

It pauses itself when scrolled out of view and draws a single frame under `prefers-reduced-motion`. `stage()` returns `null` if WebGL is missing: give the canvas a flat background colour so the page still works.

## Building a subject

- One main mass, then three to eight details that make it this product's. Count the parts before you start.
- Keep it large in the frame. For `glass`, let the screen crop it.
- Movement is one thing, slowly: a turn of 0.1 to 0.2 radians a second, or none.
- Look at the render. Expect three or four rounds of moving the camera and the light before it is good.

## Where it goes wrong

- A blob with no reason. `glass` is the easiest look to make generic. Shape the form from something about the product (a ring for a loop, a stack for layers, a lens, a knot), not a random lump.
- Thin parts under 0.03 units flicker. Make them thicker or leave them out.
- `mod` repetition with shapes wider than the cell: neighbours cut each other. Keep the solid inside half the spacing.
- Text over a busy render. Put copy on the calm part (the sky, the dark side, the empty page) or outside the canvas.
- More than one live canvas the size of the screen. One large render per page; small ones are fine.
