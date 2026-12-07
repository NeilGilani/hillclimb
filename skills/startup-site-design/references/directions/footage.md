# Direction: footage (after atomarine.co)

The whole first screen is moving footage of the real thing, with the company's claim in capitals across the bottom edge and one bright button. Hardware, confident, cinematic.

**Choose it for** physical products, energy, robotics, vehicles, construction, anything that exists in the world and looks good from the air.

## First screen (measured at 1440 by 900)

- Video fills the screen, edge to edge, slightly larger than the screen so it can drift. No tint over it.
- Nav 72px, fixed, transparent (set its ink per section: pale over the picture and dark bands, dark over white): a small mark and the name in wide capitals on the left at x 72; one button on the right, 40px tall, 16px side padding, radius 4px, filled with the accent (theirs is a yellow, `#ffef3b`) with near-black 16px weight 500 text.
- A short paragraph at 16px, white, line height 1.25, 300px wide, at x 72, y 519.
- At y 779: on the left a 6px accent dot and a label in capitals at 14px weight 500; on the right "scroll to see" in capitals in the accent with a down arrow.
- The headline sits on the bottom edge at y 811: Instrument Sans 81px, weight 500, capitals, line height 0.9, white, one line exactly as wide as the content (1296px). Size the type so the line fills the width.

## The rest of the page (9,580px in all)

1. **Numbers** on near-black navy (`#0e1622`): a grid of cells divided by hairlines, each with a figure in capitals at 32px weight 600, a 14px label, and a small looping drawing made of points (a cloud of dots, a tilted grid of dots, some in the accent).
2. **White section.** A dot-and-capitals label, then a heading at 48px weight 500 in deep navy (`#002349`), left. Below, a picture in the left column and a numbered list on the right: number in grey-blue at 24px, statement at 24px weight 500, a hairline between rows.
3. **Full-width pictures** with a centred 48px heading over them, alternating with white sections that explain how it is built in steps.
4. **Contact**: a centred heading over a dark picture, a form with underlined fields, and a navy footer in 14px capitals.

## Pictures below the first screen

- A small looping drawing made of points beside each number.
- The subject alone on white, lit like a product photograph (`matte`), turning slowly.
- The subject on a dark glossy floor (`matte` with `dark: true`), from a low angle.
- Before the contact section, a second full-width scene: another angle, another time of day (change `sun`, `sky` and `page`).

## Motion

- The scene is the motion. Nothing arrives on load or on scroll.
- Every transition is 0.2 seconds, ease. The button darkens on hover.
- A before-and-after picture with a handle the visitor drags is the one interactive piece.

## What makes it finished

- One typeface, weights 400 and 500 (600 for the figures in the numbers grid only), with capitals doing the work of a second voice.
- Navy, white and one bright accent. The accent is a dot, a button and a line of text.
- Radius 4px on buttons, none elsewhere. Hairlines `#d9d9d9` on white.
- Every label starts with a small dot.

## Making the picture

Real footage from the user is the point of this direction: ask for it. Use `worlds/real.md`.

Without footage, render a live scene instead with `assets/gl.js` (see `worlds/render.md`): look `sea` gives open water and sky from the air with your structures on it; look `matte` with `dark: true` gives a product standing in a pool of light. Keep the scene simple and large, and say in the label that it is a rendered scene if the real thing does not exist yet. The small point drawings are a canvas of dots placed on a noise surface (`noise()` in `assets/line.js`) and projected with `wire()`'s arithmetic.

## Making it yours

Change the subject, the accent and the navy. The headline must be a plain statement of what the company makes, in five words or fewer.
