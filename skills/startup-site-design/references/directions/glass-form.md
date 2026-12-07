# Direction: glass form (after adaptionlabs.ai)

A near-white page with thin, large type, pill-shaped controls, and one polished iridescent form rising from the bottom of the first screen. Light, expensive, research-lab.

**Choose it for** AI labs, platforms, research companies, design tools, anything that wants to feel new and calm rather than technical.

## First screen (measured at 1440 by 900)

- Page `#fafafa`. Everything is centred.
- Nav at y 24, centred, about 700px wide in three pieces: a round 42px button with the mark, a pill-shaped group of five links, a pill login button. Links are 12px capitals, weight 300, each in its own 30px-tall pill with a faint white fill; the current one has a pale blue fill and blue text.
- Headline at y 181: a light grotesque (weight 200) at 56px, line height 1.0, tracking -0.02em, colour `#373737`, two lines, 660px wide, title case.
- Sentence at 20px, weight 300, line height 1.2, 612px wide, three lines.
- Two pill buttons side by side, 38px tall, 24px side padding, 20px weight 300 text: one filled `#373737` with pale text, one outlined 1px in the same grey.
- From y 520 down, the form: wide, cropped by the bottom and sides of the screen, slowly turning. Silver-white with dark blue streaks and violet and teal where it curves.

## The rest of the page (6,560px in all)

1. **Blue wash.** The background fades from the page colour into a pale sky blue and back. Centred heading 56px weight 200. Three cards 360px wide, 18px gaps: near-white fill, 1px pale blue border (`#b9cef8`), radius 12px. Each has a rendered object 220px tall at the top (a dark cube, a form inside a pixel mosaic, a stack of glass bars), a heading at 40px weight 300 on two lines, a paragraph at 16px, and two outlined pill buttons, the first with a small coloured dot.
2. **Product blocks.** A faint graph-paper grid behind. Each block has its name at 56px weight 200 fixed in a left column 456px wide, and to the right a stack of bordered cards: a feature card with a product name in a pixel face at 40px, number cards (a numeral at 84px weight 200 in a muted blue-violet, a line at 20px under it), and a row of four numerals at 72px each with a small rendered icon and label.
3. **Closing statement** at 56px, then a footer over a large soft image, with a newsletter field.

## Pictures below the first screen

- A rendered object at the top of each of the three cards, 220px tall, each built from that product's parts: one glass, one solid (`matte`), one a stack or array. Three small live canvases are fine.
- A small rendered or drawn mark beside each of the four numerals.
- A second large render, soft and pale, behind the footer.

## Motion

- Almost none. The form turns slowly (0.1 to 0.2 radians a second) and that is the page's movement.
- Nothing arrives on load or on scroll.
- Hover on a nav pill or outlined button fills it dark with pale text, in 150ms.

## What makes it finished

- One weight family: 200 for headings and numerals, 300 for everything else. No bold, no medium.
- Everything interactive is a pill (radius 120px). Cards are 12 to 24px.
- Text is grey on near-white: `#373737` for headings and a mid grey for body (theirs is `#7a7a7a`; go a step darker, about `#686868`, so it passes contrast). Never black.
- Colour comes only from the rendered objects and from thin pale-blue borders.

## Making the picture

`assets/gl.js`, look `glass` (see `worlds/render.md`). Build the form from two or three solids joined with `smin`, make it wide, and aim the camera so the screen crops it. Small card objects are the same renderer on small canvases, or `matte` for a solid object.

## Making it yours

Change the form, the tint of its reflections and the wash colour. A light humanist or grotesque with a true 200 weight is needed (for example Inter Tight 200, Geist 200, Hanken Grotesk 200).
