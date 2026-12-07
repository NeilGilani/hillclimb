---
name: startup-site-design
description: Build landing pages, marketing sites, waitlist and launch pages that look art-directed instead of AI-generated. The method comes from studying sites that founders hand-pick as good (onecli.sh, conifer.build, coarena.ai, atomarine.co, trydock.ai, experientiallabs.ai, adaptionlabs.ai). Each one is a quiet, small-type interface sitting inside one made image world (a pixel-art scene, a dithered photograph, a halftone drawing, real footage) that runs through the whole page. Carries the techniques to make such imagery in code, the measurements of those sites, a list of 801 stock parts to leave out and a detector for them. Use this whenever the user asks for a landing page, marketing site, home page, waitlist or launch page, pricing page or product site, or says a page looks "generic", "like a template", "like AI", "like slop", or asks to make one look good or redo one, even if they do not mention design. Not for dashboards, internal tools or app screens.
---

# Startup site design

A generated page looks generated because nothing on it was made. It is assembled: a gradient, some cards, an eyebrow label, a mock dashboard, a fade-in. Making those parts prettier does not help, and neither does stripping the page bare. Both were tried while building this skill and both were rejected by the person it was built for.

What the good pages have is one thing that was clearly made for them: an image world. onecli.sh is a pixel-art harbour with a vault in it, on deep green. coarena.ai is a Colosseum drawn in grey dots. conifer.build is a dithered photograph of a data hall. atomarine.co is drone footage of open sea. The interface on top is small, quiet and conventional. Nobody mistakes these for generated pages, although they use plenty of ordinary parts, because the image, the colour and the type all come from one idea.

So the work is: find the idea, make the image, keep everything else quiet.

## What is in here

| | |
|---|---|
| `references/examples.md` | What each of the seven reference sites does, with measurements. Read first. |
| `references/image-worlds.md` | How to make the imagery in code: pixel scenes, ordered dither, halftone, dithered edges, reflections. With working snippets. |
| `references/slop-patterns.md` | 801 stock parts in 16 groups, for the clean-up pass. |
| `scripts/slop.py` | Finds 51 of the most visual stock parts on the rendered page. |
| `scripts/render.py` | Screenshots the page at desktop and phone width. |

Run scripts with `python3 <skill folder>/scripts/<name>.py`. They need the `playwright` package and Chrome or Chromium, and say what to do without them.

## How to work

### 1. Find the idea: a subject and a technique

**Subject.** A place or object that stands for the product. Start from the name and the job: a vault for a secrets tool, an arena for a benchmark, the sea for an offshore company, a quayside restaurant at closing time for restaurant payroll called Tidewater. It should be something that can be drawn as a scene, and it should give you a detail that proves you thought about this product (the chairs up on the tables, the slip printing at the till).

**Technique.** One way of rendering, used for every image on the page. Choose one you can execute well:

- pixel art on a low-resolution canvas (onecli, Dock's clouds)
- ordered dither or halftone, drawn or applied to a photograph (Conifer, Coarena)
- real photography or footage the user supplies, large and untreated (Atomarine)
- a rendered object, if the user has one (Adaption)

If the user has real footage, photographs or product screens, those beat anything drawn. If they have nothing, pixel art and dither are the techniques you can make from scratch in code at a high standard; `references/image-worlds.md` shows how. Do not fake photography or 3D with CSS gradients and blurs. That is the look to get away from.

State the idea in one line before writing markup: "a quay at night in wine red and cream, pixel art, the restaurant closing up."

### 2. Choose the colour world and the type

- **Two flat page colours and one accent.** A deep, specific colour the whole hero lives in, or white; a second flat colour for alternate sections; one accent used in a few places. Take them from the subject. No gradients, glows, tints or translucency.
- **A quiet text face at regular weight.** Headings 36 to 60px at weight 400 to 500 with slightly tight spacing, body 15 to 19px. None of the reference sites sets a bold headline.
- **A second voice for character.** A pixel face or a monospace, used for the things that are data, code or belong to the image world. Decide where it goes and keep it there. The quiet text face is the default for the headline. A display pixel face may carry it instead, at 80px or more, when the imagery is pixel art and the headline is short; choose one or the other, not a mix.
- **Squared or barely rounded, flat.** Tiles are a flat tone of the page colour with no border and no shadow. A hard offset shadow (no blur) is fine in a pixel world.

### 3. Put the product in the first screen as a thing that works

onecli shows the install command with a copy button. Coarena shows the prompt box you would type into. Experiential shows its real logs screen. Find the equivalent: a command, an input that computes something true, a real row of output. It sits under one short headline and one sentence, left-aligned or centred, with the scene taking the lower part of the screen.

Do not draw a mock dashboard. If the product cannot run on the page and the user has no real screen, show its most concrete true artefact (the text message it sends, the slip it prints) rendered in the page's own style.

### 4. Build the page short, and carry the world through

- The scene anchors the hero. Animate it slowly and in steps if at all, and respect reduced motion.
- Every later image uses the same technique: small pixel or dithered drawings instead of line icons, a dithered edge where the page colour changes, the scene's water or sky returning at the end.
- Three or four sections is enough: hero, what it does, the ask, a one-line footer. Coarena's whole page is under two screens. Aim for three screens at desktop width and treat five as too long.
- The middle is where a page slides back into a template, so give it the same thought as the hero. Show at most three things there. Do not stack the same row down the page (icon, heading and paragraph on one side, a tile on the other, five times over): that is a documentation layout, and it is the weakest part of pages built with this skill so far. Lay the three out as one composition of flat tiles in unequal sizes, each holding something real (a table, a figure, a few lines of code or output), and make one of them something the visitor can operate or watch work. Whatever does not fit belongs in the README, not on the page.
- Copy says what the product is in the buyer's words. No invented customers, logos, quotes or statistics. Where a fact is missing put `[PLACEHOLDER: what belongs here]` in a `<mark>` filled with the accent colour, and list them at hand-over. A fact that is planned but not true yet (an address that is not live, a price not yet set) counts as missing: show it as it will be and put one placeholder beside it saying what is not true today. One per fact; do not repeat it each time the fact appears.
- Keep what makes it work: labelled inputs, visible focus, readable contrast, a real phone layout, alt text describing the scene.

Work in the project's stack; with no project, one HTML file with its own CSS and a canvas script.

### 5. Clean up, then look

```bash
python3 scripts/slop.py page.html
python3 scripts/render.py page.html
```

`slop.py` lists stock parts still on the page. The reference sites show 8 to 16 of the 51; the generated pages tested while building this skill 7 to 24; aim under 8, and remove first the ones that fight the world you built (gradients, glows, pill badges, eyebrow labels, scroll fades). The count only tells you what to remove. It does not tell you the page is good: a bare page scores near zero and is still not what anyone wants.

Four hits come from following this skill and can stay: the dark band (two page colours), tight tracking on headings, mono labels (the second voice), and oversized type when a pixel display face carries the headline. A canvas scene laid behind the copy is the image world, whether or not the detector reports it as a canvas background.

`render.py` writes a `.first.png` for each width, which is the first screen as a visitor gets it, and then the whole page in slices. Open every one and put the desktop `.first.png` beside a reference site. Ask:
- Is there one made image, and would you know the company from it alone?
- Does every image, edge and icon share its technique?
- Is the interface quiet enough to let it lead? Anything bold, boxed or glowing that should not be?
- Does the product thing in the first screen work?
- Below the hero: is it one composed section, or the same row repeated? How many screens long is the page?
- On the phone: does the scene still read, does anything collide?

Fix and render again. Expect several rounds on the scene itself; it is the part people judge.

### 6. Hand over

Say in a few lines: the idea, what was drawn and how, which reference site it sits closest to, any placeholders, and what real material (photographs, footage, product screens) would improve it.

## Limits to be honest about

Code-drawn pixel art and dither can be very good. Photography, footage and 3D renders cannot be produced here; if the idea needs them, say what to shoot or supply and leave a clearly marked space. And do not rebuild a reference site: take the approach, never its subject, palette, drawing or words.
