# Direction: pixel harbour (after onecli.sh)

A developer tool presented as a small pixel-art world on one deep colour, with a huge pixel headline and the install command right under it. Confident, a little playful, completely flat.

**Choose it for** developer tools, infrastructure with a metaphor (a vault, a gate, a port), open-source projects, anything installed with one command.

## First screen (measured at 1440 by 900)

- Page is one deep colour (theirs is a green, `#0b5530`). Content column 1176px wide, 132px margins.
- Nav 76px, sticky, same colour as the page. Logo left. Five text links and a star count at 16px, weight 400, type at 75% strength. One square button on the right: pale fill, dark text, 42px tall, 20px side padding, no radius.
- Headline at y 112: a pixel display face (Jersey 15) at 129px, weight 400, line height 0.86, two short lines, pale, with a hard offset shadow in the darkest green. About 580px wide: it does not span the page.
- One sentence at 19px, 80% strength, 20px below.
- The command box, 480px wide: a row of three tabs (macOS, Linux, Windows) in a monospace at 15px, 34px tall, the selected one a darker flat fill; under it one line `$ command` with a `copy` word at the right. No border, no radius.
- A trust line at 15px: "Backed by" and a compliance mark.
- The scene fills the bottom 333px edge to edge: a canvas 480 by 111 art pixels shown at three times size. A vault with keys in the middle, towers to the right, one small figure, stars, low hills, water with reflections. Four or five greens and one yellow, used only for the keys.

## The rest of the page (4,580px in all)

1. **Paper section.** The page turns to a sand colour (`#ebe6d4`) through a one-row dotted edge. Heading in the pixel face at 72px, line height 0.9, in the deep colour. Then three steps side by side divided by vertical hairlines: a pixel icon (about 48px) top left, a step number in the pixel face top right, one sentence at 19px weight 500, and a small code block in the deep colour with monospace 13px text, one value highlighted in the yellow.
2. **Tiles.** A slightly darker sand (`#e3ddc8`). Heading again at 72px. A grid of flat tiles in two sand tones (`#ebe6d4`, `#d9d2ba`), 16px gaps, no radius, no border, unequal widths in the first row. Each: a pixel icon, a title in the pixel face at 28px, one sentence at 15px.
3. **Blog row**, three cards with picture, date, title.
4. **Closing ask**, then a footer in the darkest tone (`#083f23`) with four link columns.

## Pictures below the first screen

- A pixel icon about 48px for each of the three steps, drawn from the scene's own cast (the figure, the key, a tick).
- A pixel icon on every tile.
- One small looping diagram that shows the product's path step by step, each stage lighting in turn.
- At the closing ask, the scene again: closer, or later at night, or from the other side.

## Motion

- Nothing arrives on load. The page is simply there.
- The scene moves in steps, not glides: stars blink, water shifts, one product detail moves.
- The nav is see-through at the top and becomes the solid page colour once you scroll.
- Hover changes colour or fill only, in 150ms.
- One diagram loops on a 3.2 second cycle, linear, lighting its stages one after another. A block cursor blinks every 2 seconds.

## What makes it finished

- No radius and no shadow anywhere. Every block is a flat rectangle.
- Three type families with fixed jobs: pixel face for headings and tile titles, a plain sans (Geist) for sentences, a monospace for commands and code.
- The yellow appears three times on the whole page: the keys, one icon, one highlighted token.
- Section changes are a row of dots, never a line or a gradient.

## Making the picture

`worlds/pixel.md`. One canvas for the scene, the same sprite function for the icons. Draw one central object at least a fifth of the canvas wide.

## Making it yours

Change the colour (any deep, specific hue with its own paper tone), the subject and every drawing. Keep the proportions.
