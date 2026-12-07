# Direction: dot monument (after coarena.ai)

A white page, almost empty, with a small quiet headline and the product's input box in the middle, and behind it a large structure drawn in pale grey squares rising from the bottom edge. Under two screens long.

**Choose it for** products you use by typing into them: AI tools, search, benchmarks, playgrounds. Also any product confident enough to say one thing.

## First screen (measured at 1440 by 900)

- White. Content column 1040px.
- Nav 48px, not sticky. Mark and name at 15px weight 600, with "by" and a parent name in grey at 13px. Four links at 13px in grey `#6e6e73`. A small pill button, 28px tall, 12px side padding, fill `#f5f5f7`.
- A large empty area. The headline sits at y 308, centred: system sans, 36px, weight 400, tracking -0.022em, `#1d1d1f`, one line, with two words at weight 600. Above it a 12px line with a backer mark.
- At y 385 a segmented control 680px wide, 40px tall, pill-shaped, fill `#f5f5f7`: five modes, each an icon and a word at 15px; the selected one is a white pill with a hairline shadow.
- At y 446 the box: 574px wide, about 130px tall, white, radius 16px, a hairline ring and a 1px soft shadow. Placeholder text at 14px in `#a1a1aa` that types itself through real example tasks. An attach icon bottom left, a near-black button bottom right (38px tall, radius 8px, 13px weight 500, with a small return-key mark).
- Two lines of 12px grey legal text under the box.
- The picture is a canvas the full width, from y 354 to below the fold: a monument in pale grey squares on a 6px grid (theirs is an arena, with rows of arches), its top edge broken into loose squares, drawn light enough that the text over it stays readable. The white box sits on top of it.

## The rest of the page (1,635px in all)

Only a footer: four columns of 12px links under 12px weight 600 headings, on white. There are no feature sections.

If the main ask is not the box's own button ("Talk to us", "Request access"), it is the pill in the nav and one underlined phrase in the small text under the box. Do not add a section for it.

## Motion

- The monument fades in over a quarter of a second. Nothing else arrives.
- The placeholder types itself through real examples with a blinking caret (`typeInto()` in `assets/motion.js`), and stops when the visitor types.
- The send button sits at half strength until there is text in the box.
- Hover changes colour only, in 150ms.

## What makes it finished

- Restraint. One headline, one control, one box. No section explains the product; the box does.
- The picture is in one grey (`#b0b0b0` to `#d0d0d0`) and never competes with the type.
- The placeholder cycles through four or five specific, true examples.
- Everything round is fully round (pills) except the box (16px) and its button (8px).

## Making the picture

`assets/tone.js`: light a form with `camera()` and print it with `matrix()` at a 6px cell in pale grey (see `worlds/tone.md`). Build the monument large, so it is wider than the screen and cropped by it. Repeat a bay around a curve or along a wall for arches, windows or columns. Scatter a few loose squares above the top edge: after printing, draw single cells at random positions in the three or four rows above the highest printed row, thinning with height. Where small text sits over the print, clear a white rectangle behind it first. One cell or one small part of the monument may be printed in the accent to mark the product's point.

## Making it yours

Change the monument (it should be the product's name or job turned into a building or structure) and the box (it should really accept input and respond, even if the response is a sample).
