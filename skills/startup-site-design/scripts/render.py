#!/usr/bin/env python3
"""Screenshot a page at desktop and phone width so it can be looked at.

    python render.py page.html                 # -> page.desktop.1.png, .2.png ... and page.mobile.1.png ...
    python render.py http://localhost:3000     # a running dev server works too
    python render.py page.html --out shots/home

The whole page is captured, cut into slices about 1600px tall so each one is
legible when viewed. Look at every slice, not just the first.

Needs the Python package `playwright` and either Google Chrome or Playwright's
own Chromium. If neither is available it says so; use any other browser or
screenshot tool you have instead. What matters is that the page gets looked at.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("target", help="an HTML file or a URL")
    parser.add_argument("--out", help="output path without extension (default: next to the file)")
    parser.add_argument("--max-height", type=int, default=12000, help="stop this far down a very tall page")
    parser.add_argument("--slice", type=int, default=1600, help="height of each screenshot; the page is cut into several")
    args = parser.parse_args()

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sys.exit(
            "The `playwright` package is not installed, so this script cannot take the screenshot.\n"
            "Either install it (pip install playwright) or open the page with any browser or preview "
            "tool available to you and look at it at about 1440px and 390px wide."
        )

    is_url = args.target.startswith(("http://", "https://"))
    url = args.target if is_url else Path(args.target).resolve().as_uri()
    base = Path(args.out) if args.out else (Path("page") if is_url else Path(args.target).with_suffix(""))
    base.parent.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as pw:
        browser = None
        for options in ({"channel": "chrome"}, {}):
            try:
                browser = pw.chromium.launch(headless=True, **options)
                break
            except Exception:
                continue
        if browser is None:
            sys.exit("No browser to drive. Install Google Chrome, or run: python -m playwright install chromium")
        for name, width, height in (("desktop", 1440, 900), ("mobile", 390, 844)):
            page = browser.new_page(viewport={"width": width, "height": height})
            page.goto(url, wait_until="networkidle", timeout=45_000)
            page.wait_for_timeout(500)
            full = min(page.evaluate("document.documentElement.scrollHeight"), args.max_height)
            overflow = page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
            # The first screen exactly as a visitor gets it, before the window is stretched.
            first = f"{base}.{name}.first.png"
            page.screenshot(path=first)
            print(f"{first}  ({width}x{height}, the first screen)")
            # Make the viewport as tall as the page, then cut it into slices short enough to read.
            # A hero sized in vh grows with the window here; trust the .first shot for the hero.
            page.set_viewport_size({"width": width, "height": full})
            page.wait_for_timeout(300)
            step = args.slice
            tops = list(range(0, full, step))
            if len(tops) > 1 and full - tops[-1] < 240:
                tops.pop()  # fold a sliver at the bottom into the slice above it
            for i, top in enumerate(tops, 1):
                out = f"{base}.{name}.{i}.png" if len(tops) > 1 else f"{base}.{name}.png"
                height = full - top if top == tops[-1] else step
                page.screenshot(path=out, clip={"x": 0, "y": top, "width": width, "height": height})
                print(f"{out}  ({width}x{height}, from {top}px)")
            if overflow:
                print(f"WARNING ({name}): content is wider than the screen, so the page scrolls sideways")
            page.close()
        browser.close()


if __name__ == "__main__":
    main()
