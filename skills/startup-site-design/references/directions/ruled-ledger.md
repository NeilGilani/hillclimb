# Direction: ruled ledger (after experientiallabs.ai)

A white page ruled with hairlines like an accounts book, square buttons, one flat accent, and the real product in the first screen. Dense, exact, built by people who like tables.

**Choose it for** APIs, gateways, billing, analytics, back-office tools, anything whose proof is numbers and rows.

## First screen (measured at 1440 by 900)

- White page. Two vertical hairlines run the full height of the page at x 80 and x 1360 (`#ededed`), and horizontal hairlines cross the full width at section boundaries. Content sits 40px inside the verticals.
- Nav 68px, sticky, white at 88% with the hairline under it. Logo: a 30px square mark in the accent and the name in a monospace, capitals, 14px. Six links at 15px, grey `#6b6e6b`. A star count in monospace. A square filled button, 38px tall, 16px side padding, 15px weight 500, no radius.
- A small line at 14px above the headline. Theirs is a backer mark; with no true backer or star count to show, say in a few plain words what the product is, and leave the star count out of the nav.
- Headline at x 120, y 191: Schibsted Grotesk 60px, weight 400, tracking -0.04em, line height 1.04, near-black. The first two words sit on a flat block of the accent with white text, as if highlighted with a marker.
- On the right at x 850, level with the headline: one sentence at 18px grey on two lines, then two square buttons 48px tall, 24px side padding, 16px weight 500: one filled with the accent, one white with a 1px `#dcdcdc` border.
- At y 400 a ruled strip 54px tall crossing the page, divided into cells by vertical hairlines: a grey label, then three items each with a small mark and a name at 16px, then a label at the far right.
- From y 510 the product: a panel 1200px wide, radius 18px, `#fafafa`, holding the real screen. Sidebar with sections and counts, a title and one-line description, a three-way range switch, four summary cells (label 12px, value 16px weight 600, note 12px), a table of real-looking rows in 13px with monospace for ids and figures. It runs off the bottom of the screen.

## The rest of the page (6,020px in all)

1. **A dark panel** inside the rules: heading at 46px weight 400, tracking -0.035em, two lines, left. Then a near-black block (`#0c0d0c`) holding two cards side by side divided by hairlines: name, id in monospace in the accent, a price at 46px, four ruled rows of label and value. Under them a code sample in monospace 13.5px with one token highlighted in the accent.
2. **Four tiles** in unequal widths, two rows (613 and 411px, then 411 and 613px), 16px gaps, no radius: light grey `#f4f5f4`, near-black `#111311`, light grey, pale accent tint `#e2f3e9`. Each: a heading at 26px, two lines of 16px grey text, and a real small thing (a ruled table of three rows, a two-row status list in monospace, a bar of small squares filling up).
3. **Pricing** as a ruled table, **one code block** for the quick start, a closing headline at 60px with the two buttons, a near-black footer.

## Pictures below the first screen

There are no illustrations. Every tile holds a small working thing instead:

- a ruled table of three or four real-looking rows;
- a status list in monospace (a code, a name, a time);
- a bar made of small squares that fills as you watch;
- at most one hairline diagram on the whole page.

## Motion

- Nothing arrives on load. The page is still except for the product.
- The product panel is alive: a new row arrives at the top of the table every second or two (`liveRows()` in `assets/motion.js`), and the figures above it tick with it.
- One word in the headline may change every few seconds, the old one tipping out and the new one in (`cycle()`), if the product serves several kinds of user.
- Small squares light one after another, 140ms each.
- Hover changes colour only, in 150ms. The nav stays fixed with the page blurred behind it.

## What makes it finished

- Radius is 0 on everything outside the product panel. Inside it, 6px.
- One accent, flat. It fills the primary button, the headline block, "Included" in tables and one token in code. Nothing else is coloured.
- Three greys do all the text work: `#0f110f`, `#6b6e6b`, `#8b8f8b`.
- Every tile holds data, not an icon. Monospace for anything a machine wrote.
- Section padding is 76px top and bottom; headings are always left-aligned at x 120.

## Making the picture

There is no illustration. The picture is the product: build it as working markup with plausible rows (mark invented data once as a placeholder). This first screen is about 1,200px tall by design, so the page may run to four screens. Small charts are rows of flat squares. `worlds/line.md` has rules for hairline work if a diagram is needed; `worlds/real.md` covers real screens.

## Making it yours

Change the accent, the typeface (a grotesque with tight tracking) and the product. The rules, the highlighted phrase and the square buttons are the direction.
