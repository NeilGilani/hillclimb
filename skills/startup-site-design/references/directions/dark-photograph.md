# Direction: dark photograph (after conifer.build)

A corporate, serious page: a full-width black-and-white picture of the place where the work happens, a light headline low on the left, and the products as small dark tiles holding objects built from tiny squares. Then white sections with large thin headings.

**Choose it for** infrastructure, enterprise software, compute, security, anything sold to operators and boards. It needs a picture with depth.

## First screen (measured at 1440 by 900)

- A black utility strip 28px tall with the product names at 13px in white, then a white nav 60px tall: logo left, three links beside it and three at the far right, 15px, weight 400 to 500, in a very dark navy.
- The picture fills everything below, 810px tall, edge to edge: black and white, dark, with one bright area in the middle distance (theirs is the lit end of a data-hall aisle). A few points of light on the dark sides.
- Headline low on the left at x 80, y 588: Inter Tight 52px, weight 400, tracking -0.016em, line height 1.14, white, two lines, about 500px wide.
- A white pill button under it: 44px tall, 24px side padding, 13px weight 500 dark text. Below that "Scroll to discover" at 14px beside a short vertical hairline.
- Bottom right, two product tiles stacked, 400 by 154px, 16px apart, flat `#101216`, no radius: on the left a 190px picture of an object built from small squares (a row of coloured columns, a cluster of cubes), on the right a 13px label, a 15px sentence in white, and a small circled arrow top right.

## The rest of the page (3,770px in all)

1. **White section.** Centred heading 63px, weight 400, tracking -0.024em, in dark navy, and a centred sentence at 21px in grey-blue. Three picture tiles 381 by 286px, 16px gaps, no radius, caption at 17px bottom left in white: a photograph, a square-built object on near-black, a photograph.
2. **Black band** 1176px wide: a statement in a serif italic (Newsreader 29px, line height 1.3) on the left, the brand mark drawn large and cropped on the right, with one colour in it.
3. **Numbers.** Heading 63px centred. Three tiles on `#07090f`: a chart built from small squares at the top, a numeral at about 64px weight 300, one line at 17px. A footnote with a source link under the row.
4. **Backers**: a row of logos (leave a placeholder if there are none). Black footer.

## Pictures below the first screen

- Three picture tiles: two more views of the place or product (another angle, one close detail), and one square-built object on near-black.
- The brand mark drawn very large and cropped in the black band, with the one accent colour in it.
- A chart built from small squares above each of the three numbers: columns, a cluster, a field filling up.

## Motion

- The hero picture fades in and eases down from 106% to 100% over 2.4 seconds (`settle()` in `assets/motion.js`).
- The headline, button and tiles arrive after it: 1 second each, rising 10px, easing `cubic-bezier(0.16, 1, 0.3, 1)`, 80ms apart (`arrive()`).
- Further down, each section's heading and tiles arrive once when they first come into view, the same way. Captions follow 0.8 seconds later. Chart bars grow over 0.9 seconds. Nothing repeats.
- Hover: nav links underline; tiles change nothing but the arrow.

## What makes it finished

- Two worlds only: black with white type, white with navy type. One accent colour, used inside the square-built objects.
- Headings are large and thin. Nothing on the page is bold.
- The square-built objects repeat as product pictures, charts and tiles, so the page has one way of drawing.
- Tiles have no radius and no border. The only round thing is the pill button.

## Making the picture

- **The hero.** A photograph from the user is best: show it in black and white (`filter: grayscale(1) contrast(1.1) brightness(.8)`), full width. Without one, render the place: `assets/gl.js`, look `matte` with `dark: true` and `mono: true`, a near-black page, light fog, a lit doorway or window at the far end (`emit`), the subject repeated into the distance (see `worlds/render.md`).
- **The square-built objects.** `matrix()` in `assets/tone.js` prints a lit form as a board of small squares. Pass a colour function to tint columns (see `worlds/tone.md`).

## Making it yours

Change the place, the objects and the accent. The navy can become any near-black with a little colour in it.
