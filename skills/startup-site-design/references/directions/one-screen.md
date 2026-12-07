# Direction: one screen (after trydock.ai)

The whole site is a single screen: off-white, a centred headline with small pictures set inside the line of text, one dark pill button, and soft pixel clouds along the bottom. Friendly, finished, nothing to scroll.

**Choose it for** waitlists, invitations, consumer and prosumer products, launches where there is one thing to do.

## The screen (measured at 1440 by 900; the page does not scroll)

- Page `#f7f7f4`. `min-height: 100vh`, content centred.
- Nav 74px: three links on the left from x 154, the logo in the exact centre (a small gradient orb and the name at 22px weight 600), two links and a pill button on the right ending at x 1296. Links 13.5px, weight 500, dark blue-grey at 85%. The pill is 42px tall, 20px side padding, fill `#ecece7`.
- At y 273 a small pill tag, 32px tall, same fill: a tiny dot-grid icon, a line at 15px, an arrow.
- Headline at y 325, centred: Inter 56px, weight 500, tracking -0.045em, line height 1.12, `#1b1f2b`, two lines. Inside each line, between two words, sits a 56px picture tile with radius 11px and a soft dark shadow: the pictures are part of the sentence.
- Two lines at 15px, line height 1.65, in a warm grey (`#6a5f52`), with one phrase in the dark colour and underlined.
- The button at y 540: a pill 44px tall, 24px side padding, fill `#1b1f2b`, white 13px weight 650 text, with an 18px gradient orb before the words and a soft shadow under it. Below it a 12.5px grey line with a second, quieter way in.
- Along the bottom corners, clouds in pixel art: painterly, many soft tones of pale blue, peach and white, taller at the two sides and empty in the middle.
- Over the clouds at y 823 one line at 15px weight 500, a short quoted remark, centred.
- A footer on the bottom edge: one row of 11px links and marks, including a green status dot.

## What makes it finished

- It fits one screen at every size. Nothing below.
- The pictures inside the headline. They make the line specific and are the only place a hard-edged picture appears.
- Warm greys for text, a dark blue-black for emphasis, colour only in the orb, the tiles and the clouds.
- Pills for everything pressable. This is the one direction where a soft shadow is right: under the button and the picture tiles only.

## Making the picture

- **Clouds.** `worlds/pixel.md`: a canvas at a quarter or a third of screen size, `image-rendering: pixelated`. Draw each cloud as overlapping discs by a distance test, shade with four or five pastel tones from the top down, and break the tone boundaries with the Bayer matrix. Place them along the bottom, taller at the sides.
- **Headline tiles.** Small square pictures of the product's own things. Draw them in the same pixel technique, or print a lit object with `assets/tone.js`. Do not use portraits or stock faces.

## Making it yours

Change the sky (clouds can be hills, waves, rooftops, trees), the tile pictures and the orb colours. Keep it to one screen.
