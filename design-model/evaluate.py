"""Does training help? Same briefs, three answers, side by side.

    python evaluate.py --adapter adapters/v1 [--n 12] [--model ...] [--seed 3]

Takes briefs from sites the model never saw in training (data/heldout.json).
For each one it renders three things at the same width:

    the real section    the untrained base model    the trained model

and writes them to data/eval/<run>/ as images plus an index.html gallery. The
real section is the target; the base model is what you would get without any
of this. Judge with your eyes: no score here pretends to measure taste.

It also prints a few countable habits of generic AI pages (stock Tailwind
colour names, default shadows, emoji) for each model.
"""

from __future__ import annotations

import argparse
import asyncio
import html
import json
import random
import re
import time
from collections import defaultdict
from pathlib import Path

from PIL import Image
from playwright.async_api import async_playwright

from designer import BASE_MODEL, Designer
from page import screenshot, wrap

HERE = Path(__file__).parent

HABITS = {
    "stock colour names (bg-blue-500, text-gray-600 ...)": re.compile(r"\b(?:bg|text|border|from|to|via)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b"),
    "purple or indigo gradients": re.compile(r"\b(?:from|to|via)-(?:purple|indigo|violet|fuchsia)-\d{2,3}\b"),
    "default shadows (shadow-lg ...)": re.compile(r"\bshadow(?:-(?:sm|md|lg|xl|2xl))?\b(?!-\[)"),
    "emoji": re.compile(r"[\U0001F300-\U0001FAFF☀-➿]"),
}


def pick(rows: list[dict], n: int, seed: int) -> list[dict]:
    """A spread of section kinds from as many different sites as possible."""
    rng = random.Random(seed)
    by_kind = defaultdict(list)
    for row in rows:
        if 150 <= row["tokens"] <= 2400:
            by_kind[row["kind"]].append(row)
    order = ["hero", "features", "pricing", "testimonials", "cta", "footer", "logos", "stats", "faq", "nav", "signup"]
    chosen, used_hosts = [], defaultdict(int)
    while len(chosen) < n and any(by_kind.values()):
        for kind in order:
            pool = by_kind[kind]
            if not pool or len(chosen) >= n:
                continue
            pool.sort(key=lambda r: (used_hosts[r["host"]], rng.random()))
            row = pool.pop(0)
            used_hosts[row["host"]] += 1
            chosen.append(row)
    return chosen


async def render_all(jobs: list[tuple[str, Path]]) -> None:
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel="chrome", headless=True)
        page = await browser.new_page()
        for document, out in jobs:
            try:
                await screenshot(page, document, out)
            except Exception as error:
                print(f"  could not render {out.name}: {str(error).splitlines()[0][:100]}")
        await browser.close()


def sheet(paths: list[Path], out: Path, max_height: int = 1500) -> None:
    tiles = []
    for path in paths:
        if path.exists():
            image = Image.open(path).convert("RGB")
            tiles.append(image.crop((0, 0, image.width, min(image.height, max_height))))
        else:
            tiles.append(Image.new("RGB", (1440, 200), "#7f1d1d"))
    height = max(t.height for t in tiles)
    gap = 28
    canvas = Image.new("RGB", (sum(t.width for t in tiles) + gap * (len(tiles) - 1), height), "#ff2bd6")
    x = 0
    for tile in tiles:
        canvas.paste(tile, (x, 0))
        x += tile.width + gap
    canvas.thumbnail((2400, 2400))
    canvas.save(out, quality=84)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--adapter", required=True, help="folder with the trained adapter")
    parser.add_argument("--model", default=BASE_MODEL)
    parser.add_argument("--n", type=int, default=12, help="how many briefs to run")
    parser.add_argument("--seed", type=int, default=3)
    parser.add_argument("--temperature", type=float, default=0.6)
    args = parser.parse_args()

    rows = pick(json.loads((HERE / "data" / "heldout.json").read_text()), args.n, args.seed)
    run = HERE / "data" / "eval" / Path(args.adapter).name
    run.mkdir(parents=True, exist_ok=True)

    outputs: dict[str, list[str]] = {}
    for label, adapter in (("base", None), ("trained", args.adapter)):
        print(f"\n{label}: loading")
        designer = Designer(args.model, adapter, temperature=args.temperature)
        outputs[label] = []
        for i, row in enumerate(rows):
            started = time.time()
            markup = designer.section(row["messages"][1]["content"])
            outputs[label].append(markup)
            (run / f"{i:02d}.{label}.html").write_text(wrap([markup], row["theme"]))
            print(f"  {i:02d} {row['host']} {row['kind']}: {len(markup)} chars in {time.time() - started:.0f}s")
        del designer

    jobs = []
    for i, row in enumerate(rows):
        (run / f"{i:02d}.real.html").write_text(wrap([row["messages"][2]["content"]], row["theme"]))
        for label in ("real", "base", "trained"):
            jobs.append(((run / f"{i:02d}.{label}.html").read_text(), run / f"{i:02d}.{label}.jpg"))
    asyncio.run(render_all(jobs))

    cards = []
    for i, row in enumerate(rows):
        sheet([run / f"{i:02d}.{label}.jpg" for label in ("real", "base", "trained")], run / f"{i:02d}.sheet.jpg")
        cards.append(
            f"<h2>{i:02d} · {html.escape(row['site'])} · {row['kind']}</h2>"
            f"<pre>{html.escape(row['messages'][1]['content'])}</pre>"
            f"<div class=cols><span>the real section</span><span>base model</span><span>trained model</span></div>"
            f"<a href='{i:02d}.sheet.jpg'><img src='{i:02d}.sheet.jpg' loading=lazy></a>"
        )
    (run / "index.html").write_text(
        "<!doctype html><meta charset=utf-8><title>Design model evaluation</title>"
        "<style>body{font:15px system-ui;margin:32px auto;max-width:1500px;padding:0 20px;background:#111;color:#eee}"
        "img{width:100%;border:1px solid #333}pre{white-space:pre-wrap;color:#aaa;font-size:12.5px}"
        ".cols{display:grid;grid-template-columns:repeat(3,1fr);font-size:13px;color:#aaa;margin:6px 0}h2{margin-top:48px;font-size:17px}</style>"
        "<h1>Same brief, three answers</h1><p>Left: the real section from a site the model never saw. "
        "Middle: the base model. Right: the trained model.</p>" + "".join(cards)
    )

    print("\nhabits of generic AI pages (occurrences per section, lower is better):")
    for name, pattern in HABITS.items():
        line = f"  {name}:"
        for label in ("base", "trained"):
            line += f"  {label} {sum(len(pattern.findall(m)) for m in outputs[label]) / max(1, len(rows)):.1f}"
        real = sum(len(pattern.findall(r["messages"][2]["content"])) for r in rows) / max(1, len(rows))
        print(line + f"  real {real:.1f}")
    empty = {label: sum(1 for m in outputs[label] if len(m) < 80) for label in outputs}
    print(f"  empty or broken outputs: {empty}")
    print(f"\ngallery: {run / 'index.html'}")


if __name__ == "__main__":
    main()
