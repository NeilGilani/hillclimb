"""Generate a whole landing page, section by section, with the trained model.

    python build_site.py --name Tidewater \\
        --about "Payroll for restaurants: tips, shifts and tax filings handled." \\
        --headline "Payroll that runs itself" \\
        --features "Same-day tip payouts; Shift-aware scheduling; Tax filings handled" \\
        --style Resend --adapter adapters/v1 --out out/tidewater.html

--style picks the page theme (colours and fonts) from data/styles.json, the
themes of real sites in the training set: give a site name, or `random`.
Every section is written against the same theme, which is what keeps the page
coherent. Leave --adapter off to see what the untrained base model does with
the same briefs.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import random
from pathlib import Path

from brief import brief
from designer import BASE_MODEL, Designer
from page import screenshot, wrap

HERE = Path(__file__).parent


def plan(args, features: list[str]) -> list[tuple[str, dict]]:
    """Which sections, and roughly what goes in each."""
    n = max(3, len(features))
    return [
        ("nav", {"links": 6, "buttons": 1, "words": 12}),
        ("hero", {"headline": args.headline or args.name, "buttons": 2, "images": 1, "words": 40}),
        ("logos", {"logos": 6, "words": 8}),
        ("features", {"headline": args.features_title, "subheads": features, "icons": n, "columns": min(n, 3), "words": 30 + 22 * n}),
        ("testimonials", {"headline": "", "images": 1, "words": 60}),
        ("cta", {"headline": args.cta or f"Get started with {args.name}", "buttons": 2, "words": 25}),
        ("footer", {"links": 16, "words": 50}),
    ]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--name", required=True)
    parser.add_argument("--about", required=True, help="one or two sentences on what the company does")
    parser.add_argument("--headline", default="")
    parser.add_argument("--features", default="", help="feature names separated by semicolons")
    parser.add_argument("--features-title", default="Everything you need")
    parser.add_argument("--cta", default="")
    parser.add_argument("--style", default="random", help="a site name from data/styles.json, or random")
    parser.add_argument("--adapter", default=None)
    parser.add_argument("--model", default=BASE_MODEL)
    parser.add_argument("--temperature", type=float, default=0.6)
    parser.add_argument("--seed", type=int, default=None)
    parser.add_argument("--out", default="out/site.html")
    args = parser.parse_args()

    styles = json.loads((HERE / "data" / "styles.json").read_text())
    if args.style == "random":
        theme = random.Random(args.seed).choice(styles)
    else:
        matches = [s for s in styles if s.get("site", "").lower() == args.style.lower()]
        if not matches:
            raise SystemExit(f"No style named {args.style!r}. Try one of: {', '.join(sorted(s['site'] for s in styles)[:40])} ...")
        theme = matches[0]
    print(f"style: {theme.get('site')} ({'dark' if theme['dark'] else 'light'}, {theme['bg']}, accent {theme.get('accent')})")

    features = [f.strip() for f in args.features.split(";") if f.strip()]
    designer = Designer(args.model, args.adapter, temperature=args.temperature)
    sections = []
    for kind, outline in plan(args, features):
        markup = designer.section(brief(kind, args.name, args.about, theme, outline))
        print(f"  {kind}: {len(markup)} chars")
        if markup:
            sections.append(markup)

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    document = wrap(sections, {**theme, "title": args.name})
    out.write_text(document)

    async def shot() -> None:
        from playwright.async_api import async_playwright

        async with async_playwright() as pw:
            browser = await pw.chromium.launch(channel="chrome", headless=True)
            await screenshot(await browser.new_page(), document, out.with_suffix(".jpg"))
            await browser.close()

    asyncio.run(shot())
    print(f"wrote {out} and {out.with_suffix('.jpg')}")


if __name__ == "__main__":
    main()
