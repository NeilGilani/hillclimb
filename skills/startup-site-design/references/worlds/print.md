# Two-ink print

Large flat shapes in two inks on off-white paper. Where the inks overlap they make a third, darker colour, as on a risograph or screen-printed poster. It is the warm world: use it when the product is for people at home, in a shop, in a neighbourhood, at an event.

It is plain SVG. The sample in `assets/sampler.html` (last cell) is tested.

## How it is built

```html
<svg id="scene" viewBox="0 0 1200 520" role="img" aria-label="Describe the picture."></svg>
<script>
const NS = 'http://www.w3.org/2000/svg';
const el = (p, tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); p.appendChild(e); return e; };
const s = document.getElementById('scene'), A = '#e4572e', B = '#1f5fa8';

// one group per ink; multiply makes the overlap; the second ink sits a little off, as on a real press
const a = el(s, 'g', { fill: A, style: 'mix-blend-mode:multiply' });
const b = el(s, 'g', { fill: B, style: 'mix-blend-mode:multiply', transform: 'translate(3 2)' });

// a tint: dots of an ink, for a lighter tone without opacity
const pat = el(el(s, 'defs'), 'pattern', { id: 'tintB', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(30)' });
el(pat, 'circle', { cx: 3, cy: 3, r: 1.5, fill: B });

el(a, 'circle', { cx: 800, cy: 190, r: 150 });                       // ink A: the big warm shape
el(b, 'rect', { x: 0, y: 0, width: 1200, height: 330, fill: 'url(#tintB)' });   // ink B as a tint: sky
// ink B solid: ground, cut with a wave built from two sines
let d = 'M0 520 L0 390'; for (let x = 0; x <= 1200; x += 12) d += ` L${x} ${390 - 40 * Math.sin(x / 150) - 18 * Math.sin(x / 60 + 1)}`;
el(b, 'path', { d: d + ' L1200 520 Z' });
</script>
```

## Rules of the technique

- **Two inks and the paper.** Choose inks whose overlap is a dark neutral: orange and blue, red and teal, pink and green, yellow and violet. The overlap colour is the page's dark: set the type in it, or in the darker ink.
- **Paper is off-white** (`#f1ead9`, `#f4efe6`), and it is the page colour, so the picture has no frame.
- **Build the subject from simple cuts:** circles, half-discs, rectangles, triangles, wave edges, arcs. A dozen shapes at most. No outlines, no faces, no hands. A loaf is a half-disc with three slashes; a shopfront is a rectangle, an awning of triangles and a door.
- **Big.** The largest shape should take a third of the picture. Detail comes from overlap, not from small parts: plan what crosses what.
- **Tones come from tints**, not opacity: the dot pattern above, or stripes. One tint size on the page.
- **The offset** of the second ink is 2 or 3px, everywhere the same.

## Carrying it through the page

- **Section backgrounds** are a solid block of one ink with type in paper colour, or paper with type in the dark.
- **Small pictures** are two or three shapes with one overlap: a cup, a key, a bag. Same inks, same offset.
- **Section edges** are a cut: a wave or a zigzag in the next section's colour.
- **Buttons** are a flat block of ink A with a hard offset block of ink B behind, no blur.

## Where it goes wrong

- A third ink, or a gradient. It stops being a print.
- Thin outlines and small details. They read as clip art.
- A tint over everything. Leave bare paper; it is the lightest tone you have.
- `mix-blend-mode` on a group that sits over a dark section: multiply needs light paper under it. Keep the picture on paper.
- Figures of people. Flat people are the most recognisable stock illustration there is. Show the place and the things.
