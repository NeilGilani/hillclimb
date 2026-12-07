---
name: startup-site-design
description: >-
  Build landing pages, marketing sites, waitlist and launch pages to the standard of the best startup sites instead of looking AI-generated. Carries seven complete design directions, each measured from a site founders hand-picked as good (onecli.sh, conifer.build, adaptionlabs.ai, experientiallabs.ai, coarena.ai, atomarine.co, trydock.ai): layout, type sizes, colour, components, page outline and the kind of picture each uses. The agent chooses which one to go after. Also carries tested code to make the pictures (live rendered 3D for glass forms, product shots and open sea; lit forms printed as dots, squares, dither or engraving; hairline drawings; two-ink print; pixel scenes), a list of 801 stock parts to leave out and a detector for them. Use this whenever the user asks for a landing page, marketing site, home page, waitlist or launch page, pricing page or product site, or says a page looks "generic", "like a template", "like AI", "like slop", or asks to make one look good or redo one, even if they do not mention design. Not for dashboards, internal tools or app screens.
---

# Startup site design

A generated page looks generated because nothing on it was made and nothing on it was decided. It is assembled from parts everyone has: a gradient, some cards, an eyebrow label, a mock dashboard, a fade-in. Making those parts prettier does not help, and neither does stripping the page bare.

The good pages are each the result of a hundred small decisions that agree with each other. conifer.build is a black-and-white photograph of a data hall with a thin 52px headline low on the left. adaptionlabs.ai is near-white with weight-200 type, pill controls and an iridescent form rising from the bottom. experientiallabs.ai is ruled like a ledger, with square buttons and its real product on the first screen. coarena.ai is almost empty: a 36px headline, a box to type in, an arena in pale grey squares. atomarine.co is drone footage with capitals across the bottom edge. onecli.sh is a pixel-art harbour on deep green. trydock.ai is one off-white screen with pictures set inside the headline.

No two look alike, and none could be averaged with another. So this skill does not teach a house style. It carries those seven as complete directions, measured, and you choose one and build to its standard.

## What is in here

| | |
|---|---|
| `references/examples.md` | The seven directions side by side, and how to choose. Read first. |
| `references/directions/*.md` | One file per direction: the first screen with measurements, the page outline, what makes it finished, how to make its picture. Read the one you chose, closely. |
| `references/worlds.md`, `references/worlds/*.md` | The picture techniques, with code: rendered 3D, tone prints, line drawings, two-ink print, pixel scenes, real material. Read the one your direction names. |
| `assets/gl.js`, `assets/tone.js`, `assets/line.js` | Tested drawing code to copy into the page. |
| `assets/motion.js` | The few kinds of motion the reference sites use. |
| `references/copy.md` | How to write the words so they sound like a person, and what gives generated copy away. Read before writing any. |
| `assets/sampler.html` | One small sample of each 2D technique. Render it to see them. |
| `references/slop-patterns.md` | 801 stock parts in 16 groups, for the clean-up pass. |
| `scripts/slop.py` | Finds 51 of the most visual stock parts on the rendered page. |
| `scripts/render.py` | Screenshots the page at desktop and phone width. |
| `scripts/copy.py` | Prints the page's words in reading order and flags the ones that sound generated. |

Run scripts with `python3 <skill folder>/scripts/<name>.py`. They need the `playwright` package and Chrome or Chromium, and say what to do without them.

## How to work

### 1. Choose a direction and a subject

**Direction.** Read `references/examples.md` and decide which of the seven sites this company should be going after. It is your call. Judge by what the product is used through, who buys it, what real material the user has, and what you have already made: if the project or conversation holds pages made with this skill for other brands, go after a different site. Then read that direction's file.

**Subject.** The thing the picture shows: a place or object that stands for this product and no other. Start from the name and the job. A vault for a secrets tool, an arena for a benchmark, the sea for an offshore company. Find the two or three details that prove you thought about this product.

State both in one line before writing markup: "Dark photograph, for a cold-chain logistics company: a refrigerated warehouse aisle at night, pallets repeating into fog; product tiles show a pallet and a sensor built from squares."

### 2. Build the first screen to the direction's measurements

The direction file gives positions, sizes, weights, tracking, radii and spacing taken from the real site at 1440 by 900. Treat them as the specification. The quality of these sites is in those numbers: a 36px headline where you would have reached for 64, weight 200 where you would have used 600, a button 38px tall, a nav link at 13px. When your instinct and the file disagree, the file is right.

What you change: the subject, every drawing, the words, the hues (keep the relationships: one deep colour and its paper, near-white and grey type, navy and one bright accent), and the typeface family within the direction's rules.

Put the product in the first screen as a thing that works, in the place the direction gives it: a command with a copy button, a box that accepts input and answers, a real table of rows. A decorative picture of a dashboard is the stock part to avoid. A working panel with plausible rows, marked once as sample data, is the product shown honestly: build that. If the product cannot run on the page at all, show its most concrete true artefact.

### 3. Make the picture

Each direction names its technique. Read that file in `references/worlds/` and copy the code from `assets/`. The picture is the part people judge, so give it most of your time: render, look, move the camera, add the details, render again.

If the user has real footage, photographs or product screens, use them. Do not fake photography or 3D with CSS gradients and blurs; `assets/gl.js` renders real three-dimensional scenes when a direction needs one. A rendered subject must be painted (`paint`), have its small parts and sit in real light: a grey shape is a model, not a picture. `references/worlds/render.md` lists what makes one read as real.

### 4. Build the rest of the page from the direction's outline

- Follow the outline in the direction file, in its order, with its type sizes and tile shapes. Build the first two or three parts of it, not all: aim for three to four screens at desktop width unless the direction is shorter (dot monument is under two, one screen is one).
- Every section below the hero has a made picture or a working thing in it. The direction file lists them under "Pictures below the first screen": make each one, in the hero's technique. A section of headings and paragraphs alone is not finished, and this is where pages built with this skill have been weakest.
- Add the direction's motion, and only that. Each direction file has a "Motion" part measured from the real site; `assets/motion.js` has the code. Most of these sites move very little: one thing that loops or responds, hovers of 150ms, and nothing sliding in as you scroll unless the direction says so.
- Every tile holds something real: a table, a figure, a few lines of code or output, a small picture. One thing on the page should respond to the visitor; if the direction has nothing below the hero, that is the thing in the first screen.
- Do not stack the same row down the page (icon, heading and paragraph beside a tile, five times). That is a documentation layout.
- Write the words last and write them like a person (`references/copy.md`): start from the user's own phrasing, say facts only this product can say, keep sentences short and uneven, and leave out every word a founder would not say aloud. No invented customers, logos, quotes or statistics. Where a fact is missing put `[PLACEHOLDER: what belongs here]` in a `<mark>` and list them at hand-over. Colour the mark with the accent, or with the text colour on a pale tint where the direction has no accent or the accent would not be readable there. Invented rows in a demo table get one placeholder for the table, not one per row. A fact that is planned but not true yet counts as missing.
- Keep what makes it work: labelled inputs, visible focus, readable contrast, a real phone layout, a text description of every picture.

Work in the project's stack; with no project, one HTML file with its own CSS and script.

### 5. Clean up, then look

```bash
python3 scripts/slop.py page.html
python3 scripts/copy.py page.html
python3 scripts/render.py page.html
```

`slop.py` lists stock parts on the page. The reference sites show 8 to 16 of the 51; aim under 10 and remove the ones your direction does not use. The count only tells you what to remove. It does not tell you the page is good.

Hits that come from a direction can stay: a dark band, muted grey text, a fixed or sticky nav, tight tracking, mono or small-capital labels, hairline rules, pills and a soft button shadow in the one-screen and glass-form directions, the pale wash and the small coloured dot on a pill in glass-form, oversized type in pixel harbour and footage, unequal tiles.

`copy.py` prints the words on the page in reading order and flags the ones that sound generated. Rewrite each flagged sentence from its fact (a synonym does not fix it), then read the whole printout aloud and change every line you would not say to a person.

`render.py` writes a `.first.png` for each width (the first screen as a visitor gets it) and then the page in slices. Open every one. Put the desktop `.first.png` beside the measurements in the direction file and check them one by one: nav height, headline size and position, button height, where the picture starts. Then ask:
- Would the company's founders be glad to be mistaken for the reference site?
- Is the picture this product's, or a sphere, a globe, some hills, a blob?
- Is anything bolder, bigger, rounder or more boxed than the direction says?
- Does the product thing in the first screen work?
- Does every section below it have a made picture or a working thing?
- Does anything move that the direction does not ask for? Does the one thing that should move, move?
- On the phone: does the picture still read, does anything collide?

Fix and render again. Expect four or more rounds. The gap between a good page and these sites is usually closed in the last two.

### 6. Hand over

Say in a few lines: the direction and why you chose it, the subject, what was made and how, any placeholders, and what real material (photographs, footage, product screens) would improve it.

## Limits to be honest about

The directions give the approach. Never take a reference site's subject, palette, drawings or words, and never rebuild one of them. Real footage and photographs cannot be produced here: the rendered scenes stand in well, and real material from the user is still better, so say what to shoot.
