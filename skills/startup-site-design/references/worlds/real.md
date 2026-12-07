# The real thing

When the user has photographs, footage or real product screens, they are the image world. atomarine.co is drone footage of open sea, full screen, with the headline at the bottom edge. experientiallabs.ai is its real logs screen on a white page ruled with hairlines.

Only use this world with material the user actually supplied. Do not fetch stock photographs, generate pictures, or fake a product screen. If the material does not exist, choose another world and say at hand-over what to shoot.

## Two ways to use it

**Untreated and large.** Footage or a strong photograph fills the first screen, edge to edge, with nothing over it but the navigation and one line of type. No overlay tint, no gradient to "help legibility": place the type on a calm part of the frame instead, or under the picture. Take the two page colours from the photograph itself.

```html
<video autoplay muted loop playsinline poster="still.jpg" aria-label="Describe what is shown.">
  <source src="footage.mp4" type="video/mp4">
</video>
```

Pause it under `prefers-reduced-motion` and show the poster.

**Printed through a screen.** A photograph that is ordinary on its own (a team shot, a product on a desk, a phone snap of the workshop) becomes part of the page when it is printed in one ink. `fromImage()` in `assets/tone.js` turns a loaded image into a tone picture; print it with one of the screens in `worlds/tone.md`. Every photograph on the page goes through the same screen at the same cell size.

```js
const img = new Image(); img.src = 'workshop.jpg';
img.onload = () => {
  const { g, W, H } = fit(canvas, 420), cell = 2, w = Math.ceil(W / cell), h = Math.ceil(H / cell);
  atkinson(g, fromImage(img, w, h, 1.3), w, h, cell, '#111');
};
```

## A real product screen as the picture

Show the real screen at a size where its text can be read, flat on the page: no browser frame, no tilt, no shadow, no glow behind it. Let it run off the bottom of the first screen or the edge of the page rather than shrinking it to fit. Rule the page around it with hairlines in the same grey the screen itself uses, so the page looks like an extension of the product.

If the screen can be rebuilt as working markup (a table that sorts, a log that scrolls), that is better than a picture of it.

## Where it goes wrong

- A dark tint or gradient laid over the photograph.
- A device mock-up around a screenshot.
- Mixing treated and untreated photographs.
- Material that is not the user's.
