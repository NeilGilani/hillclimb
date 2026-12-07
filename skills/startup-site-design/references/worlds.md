# The techniques

An image world is one way of making pictures, used for every picture on the page. This skill carries six techniques, each with its own file and tested code. The direction you chose in `directions/` names the technique it uses; read that technique's file. Use the rest of this file when a direction leaves the choice open, or when you are adapting a direction to a subject it was not made for.

To see them all first, render the sample sheet: `python3 scripts/render.py assets/sampler.html` (copy the `assets` folder somewhere writable if the skill folder is read-only). Its subjects are placeholders. Never reuse them.

## The six

| World | What it looks like | Suits | The page it wants | File |
|---|---|---|---|---|
| **Tone picture, printed** | A real-looking form or scene with light and shadow, printed in one ink through a screen: halftone dots, ordered dither, Atkinson dither, engraving lines, or characters | Almost anything serious. Dots: research, AI labs, finance, law, health. Dither: infrastructure, compute, hardware, security, data. Engraving lines: money, trust, provenance, craft, food and drink. Characters: command-line tools, agents, language products | White or black with one ink. Engraving likes paper and one deep ink | `worlds/tone.md` |
| **Line drawing** | Hairlines in one weight, drawn by arithmetic: ridge lines of a surface, survey-map contours, a wireframe in perspective, a measured drawing with dimensions | Ridges and contours: climate, mapping, energy, logistics, sensors, anything with terrain or signal. Wireframe: robotics, 3D, space, simulation, manufacturing. Measured drawing: hardware, construction, physical products, systems with real parts | White, paper, or one deep colour (blueprint blue, black). One ink and at most one accent line | `worlds/line.md` |
| **Two-ink print** | Large flat shapes in two inks that overlap to make a third colour, like a risograph poster | Consumer products, food, neighbourhoods, education, events, communities, anything warm or made for people rather than teams | Off-white paper and the two inks. Type in the darker ink | `worlds/print.md` |
| **Pixel scene** | A small scene drawn on a low-resolution canvas with hard pixels | Developer tools with a sense of play, games, hobby and community products, a product whose story is a place | A deep flat colour or off-white. A pixel or mono second voice | `worlds/pixel.md` |
| **Rendered 3D** | A live three-dimensional scene: a polished iridescent form, a solid object in soft light, open sea under a sky | When a direction calls for footage, a photograph or a rendered object and the user has none. Labs and platforms (glass), hardware and products (matte), anything offshore or outdoors (sea) | Near-white for glass, white or near-black for matte, full screen for sea | `worlds/render.md` |
| **The real thing** | The user's own photographs, footage or product screens, large, either untreated or printed through a tone screen | Any company that has them. Physical products, places, hardware, anything already shot | Whatever the material is: take the page colours from it | `worlds/real.md` |

The tone world is really several: a form printed in soft grey dots on white and the same form in hard dither on black are different pages.

## How to choose

1. **Start from what the user has.** Real footage, photographs or product screens beat anything drawn. Use `worlds/real.md`.
2. **Then from the subject.** Ask what kind of thing the subject is. An object or building with volume wants light and shadow: a tone picture. A surface, a map, a route, a signal or a structure wants lines. A place with small life in it wants pixels. A meal, a street, a gathering wants flat printed shapes.
3. **Then from temperament.** How would this company dress? Grave and exact, technical and dry, warm and local, playful. The table's "suits" column is about this. A clinic in pixel art is as wrong as a clinic in gradients.
4. **Write two candidates in two different worlds** before you choose, each as one line (subject, world, page colours). Pick the one where the subject and the technique say the same thing, and note in a few words why the other lost.
5. **Do not repeat yourself.** If the project or the conversation already holds pages made with this skill for other brands, choose a world they did not use. Pixel art was the first world this skill had and pages made with it kept coming out as pixel scenes on a dark colour with cream type. That is now the thing to avoid by default: take it only when rule 2 or 3 points there on its own.

## What changes with the world

The world decides more than the picture.

- **Page colours.** Four of the seven reference sites are white or near-white. A deep colour with cream type is one option among several: white with one ink, black and white, off-white paper with two inks, blueprint blue with pale lines.
- **Second type voice.** A monospace for line drawings, dither and characters. A pixel face only in the pixel world. In the print world the second voice can be a heavier weight or capitals of the same family, set small.
- **Where the picture sits.** Along the bottom of the first screen (a scene with a horizon). To the right of the copy (an object). Full width behind the copy, kept pale (contours, ridges). As a band between the headline and the product. Choose by the picture's shape. Do not put every picture at the bottom.
- **How it carries through.** The same technique makes the small pictures, the section edges and the end of the page. Each world file says how.

## Whatever the world

- One subject, large. The main form takes at least a third of the picture's width.
- One technique. Never dots in the hero and pixels in the icons.
- The subject is this product's and no one else's. A plain sphere, a bare globe, an abstract blob or generic hills are the stock parts of these techniques. Add the two or three details only this product would have.
- Flat inks. No gradients, glows, blur or translucency in what the visitor sees.
- Redraw on resize, and re-compose for a phone rather than shrinking: draw the main form larger and drop the minor ones.
- Give every canvas `role="img"` and an `aria-label` that describes the picture.
- Motion is slow and optional. With `prefers-reduced-motion`, draw once and stop.
