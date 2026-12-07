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

## Surfaces

A grey shape is a model. A painted one is a thing. Give the subject its colours with a second function, `paint`, which returns the colour at a point, and optionally `gloss` (0 chalk, 0.3 painted metal, 0.8 polished or glass). Inside them, call your own part functions to find out which part the point is on:

```js
stage(canvas, { look: 'matte', page: '#ffffff', eye: [5.5, 3.2, 8], at: [0, 1.3, 0], zoom: 2.3,
  map: `
float hull(vec3 p){ vec3 q = p - vec3(0., .55, 0.); q.z = abs(q.z) - 1.15; return sdRound(q, vec3(3.2, .55, .5), .22); }   // two hulls
float deck(vec3 p){ return sdBox(p - vec3(0., 1.2, 0.), vec3(2.9, .08, 1.55)); }
float house(vec3 p){ return sdRound(p - vec3(-.9, 1.95, 0.), vec3(1.1, .68, 1.05), .1); }
float windows(vec3 p){ return sdBox(p - vec3(-.9, 2.15, 0.), vec3(1.12, .2, 1.07)); }
float map(vec3 p){ return min(min(hull(p), deck(p)), house(p)); }`,
  paint: `vec3 paint(vec3 p, vec3 n){
    float h = hull(p), d = deck(p), c = house(p);                                                          // which part is nearest?
    if (h < d && h < c) return p.y < .5 ? hex(0x1b2430) : hex(0xe8551c) * mix(.8, 1., seams(p, n, .8));   // hull: dark below the waterline, orange above, with panel joints
    if (c < d) return windows(p) < .01 ? hex(0x1a2a36) : vec3(.9, .91, .9) * mix(.82, 1., seams(p, n, .7)); // deckhouse, with a band of dark glass
    return hex(0x5f676b) * (.85 + .3 * noise(p.xz * 9.)); }`,                                              // worn deck
  gloss: `float gloss(vec3 p){ return house(p) < deck(p) && windows(p) < .01 ? .9 : hull(p) < deck(p) ? .45 : .2; }` });
```

Decide the part by which distance is smallest, as above. Testing `part(p) < 0.02` works close up and fails far from the camera, where the hit point sits a little off the surface.

For something that gives off light (a lamp, a lit screen, a window at night) add `emit`: `emit: \`vec3 emit(vec3 p){ return lamp(p) < .03 ? vec3(3., 2.6, 2.) : vec3(0.); }\``. For a black-and-white picture pass `mono: true`.

What makes a render read as real, in order of effect:
- **Two or three colours with a job each**, taken from how the real thing is painted: a hull colour, a waterline, a deck, safety yellow on what people grab.
- **A dark band of glass** wherever there would be windows or a screen, with high gloss.
- **Panel joints** on large flat faces: multiply the colour by `mix(.8, 1., seams(p, n, .8))`. Use it on flat faces, not on cylinders.
- **Small parts**: a mast, a rail, a hatch, feet, a cable. Six small parts do more than a better big shape.
- **A slightly rounded edge** on every box (`sdRound`), because real edges catch light.
- **A low sun** from the side (`sun: [0.6, 0.45, 0.4]`) so faces differ and shadows are long.

The renderer adds the rest: sunlight with soft shadows, cool light from the sky, warm bounce from below, highlights, reflections in water and on a dark floor, wake where the subject meets the sea, haze with distance, film grain, and a film-like curve so bright areas roll off instead of clipping.

## Three looks

**`glass`**: a polished, iridescent form on the page colour. No floor. Make the form from two or three solids joined softly, wide rather than tall, and set the camera so the edge of the canvas crops it.

```js
stage(document.getElementById('scene'), { look: 'glass', page: '#fafafa', dark1: '#1b2740',
  eye: [0, 0.6, 6], at: [0, 1.3, 0], zoom: 2.3,
  map: `float map(vec3 p){ p.xy *= rot(.35); p.xz *= rot(T * .15);
    float a = sdTorus(p.xzy, 1.5, .62), b = sdSphere(p - vec3(.9, .2, .3), .95);
    return smin(a, b, .9) - .08 * sin(p.x * 2. + T * .4) * sin(p.y * 2.3); }` });
```

`page` must equal the page colour. `dark1` is the dark of the studio flags that streak the reflections (a deep blue, plum or green; the darker it is, the more the form reads as polished metal). `soft` runs from 0 (hard chrome) to 1 (frosted); 0.3 is the default. `iridescence` (default 0.6) sets how much colour plays across it.

**`matte`**: a solid subject in sunlight with a real shadow. On a light page the floor only catches the shadow (tinted cool, not black), so the object stands on the page like a product photograph. With `dark: true` it stands on a dark glossy floor that reflects it, and everything falls off into the page colour: use a near-black `page`, a slightly lighter `dark1` for the floor, and `fog` between 0.0004 (a long hall with a lit far end) and 0.006 (close and murky) for depth.

```js
stage(canvas, { look: 'matte', dark: true, page: '#050608', dark1: '#050608', light: '#e9e9e6', fog: 0.004, grain: 0.05,
  eye: [0, 1.7, 9], at: [0, 1.5, 0], zoom: 1.3, sun: [0.15, 1, 0.35],
  map: `float map(vec3 p){ vec3 q = p; q.x = abs(q.x) - 2.3; q.z = mod(q.z + 1.1, 2.2) - 1.1;   // two rows of cabinets, repeated into the distance
    return sdBox(q - vec3(0., 1.7, 0.), vec3(.75, 1.7, 1.)); }` });
```

`light` is the subject's colour where you have not written `paint`. For a black-and-white picture, pass `mono: true`.

**`sea`**: open water to the horizon, seen from above, with moving swell, sun glitter, haze and soft cloud. Your `map` places structures on it; leave it out for empty sea.

```js
stage(canvas, { look: 'sea', eye: [0, 16, 38], at: [0, 0, 0], zoom: 1.5, sun: [-0.5, 0.55, -0.6],
  map: `float map(vec3 p){ vec3 q = p; q.x = abs(q.x) - 7.;                                      // two platforms and a bridge
    float deck = sdBox(q - vec3(0., 2.4, 0.), vec3(4.2, .5, 3.)), hall = sdBox(q - vec3(0., 4.2, 0.), vec3(3.6, 1.3, 2.5));
    vec3 l = q; l.x = abs(l.x) - 3.2; l.z = abs(l.z) - 2.2; float legs = sdCyl(l - vec3(0., .8, 0.), .45, 1.8);
    return min(min(deck, hall), min(legs, sdBox(p - vec3(0., 2.6, 0.), vec3(3., .12, .5)))); }` });
```

`dark1` is the deep-water colour (keep it dark and a little grey: `#0c3350`, not a swimming-pool blue), `page` the haze at the horizon, `sky` the sky overhead, `chop` the wave height (0.5 calm, 1.5 rough). The water reflects your subject and breaks white around it. For dusk, use a low `sun`, an orange-grey `page` and a deep `sky`.

## Options for every look

Rays stop 80 units from the camera, so keep the scene within that. `edge: 1` (dark `matte` only: fade to the page colour at the canvas edges, for a render that sits on a dark page rather than filling a band), `eye` and `at` (camera position and target), `zoom` (higher is closer), `sun` (direction to the light), `grain` (film grain, default 0.03), `exposure` (default 1), `grade` (how far shadows lean cool and lights warm, default 1), `vignette` (darker corners on full-bleed scenes, default 0.5), `quality` (default 0.8; lower it to 0.6 for a full-screen canvas on slow machines), `still: true` (draw once), `time` (starting time, useful to choose a frame).

It pauses itself when scrolled out of view and draws a single frame under `prefers-reduced-motion`. `stage()` returns `null` if WebGL is missing: give the canvas a flat background colour so the page still works.

## Building a subject

- One main mass, then three to eight details that make it this product's. Count the parts before you start.
- Keep it large in the frame. For `glass`, let the screen crop it.
- Movement is one thing, slowly: a turn of 0.1 to 0.2 radians a second, or none.
- Look at the render. Expect three or four rounds of moving the camera and the light before it is good.

## Where it goes wrong

- A blob with no reason. `glass` is the easiest look to make generic. Shape the form from something about the product (a ring for a loop, a stack for layers, a lens, a knot), not a random lump.
- A canvas whose height comes from a flex or grid track. The renderer sets the canvas's pixel height each frame, so give the canvas a fixed CSS height (or `aspect-ratio`), or it grows.
- Bending or twisting space before measuring a solid stretches distances and the form can vanish: multiply the result by 0.6 or so when you do.
- A pale, washed-out glass form. Use a darker `dark1`, and `quality: 1` so the edges stay sharp on ordinary screens.
- Far things beyond the 80-unit limit vanish. For a field of distant objects, draw them smaller and nearer rather than full size and far.
- One camera for every width. On a phone the canvas is tall and narrow: call `stage()` with a different `eye`, `at` and `zoom` under 700px so the subject still fills the frame.
- Thin parts under 0.03 units flicker. Make them thicker or leave them out.
- `mod` repetition with shapes wider than the cell: neighbours cut each other. Keep the solid inside half the spacing.
- Text over a busy render. Put copy on the calm part (the sky, the dark side, the empty page) or outside the canvas.
- More than one live canvas the size of the screen. One large render per page; small ones are fine.
