"""Visit well-designed sites and save each page as clean, sectioned Tailwind HTML.

    python capture.py sites.txt                 # every site in the list
    python capture.py sites.txt --limit 5       # a quick pass
    python capture.py https://linear.app --check  # one site, plus before/after screenshots

Output: data/raw/<host>__<page>.json, one file per page.

It is a polite crawler: it obeys robots.txt, loads at most three pages per
site, and never retries a site that says no.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
import urllib.error
import zlib
import urllib.request
import urllib.robotparser
from pathlib import Path
from urllib.parse import urljoin, urlparse

from playwright.async_api import async_playwright

from fidelity import open_bytes, pair_sheet, score
from page import screenshot, wrap

HERE = Path(__file__).parent
DISTILL = (HERE / "distill.js").read_text()
RAW = HERE / "data" / "raw"
CHECK = HERE / "data" / "check"
PAIRS = HERE / "data" / "pairs"
# For scoring only: make stand-ins solid enough to register as content.
SOLID = "<style>[data-img],[data-logo],[data-icon]{background:color-mix(in srgb,currentColor 45%,transparent)!important}</style>"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 hillclimb-design-crawler"
ROBOTS_NAME = "hillclimb-design-crawler"
WANTED = re.compile(r"/(pricing|product|features|platform|customers|about|company|enterprise|solutions)/?$", re.I)
STILL = "*,*::before,*::after{animation-duration:.001s!important;animation-delay:0s!important;transition-duration:.001s!important;transition-delay:0s!important;scroll-behavior:auto!important}"


def slug(url: str) -> str:
    parts = urlparse(url)
    path = parts.path.strip("/").replace("/", "_") or "home"
    return f"{parts.netloc.removeprefix('www.')}__{path}"[:120]


def allowed(url: str, cache: dict) -> bool:
    """robots.txt, read the way RFC 9309 says to.

    A 4xx for robots.txt itself means the site has not published rules, so
    nothing is disallowed. If the file cannot be reached at all (5xx, network
    error) we stay away. Python's built-in parser treats 401 and 403 as
    "everything is forbidden", which wrongly skips every site whose CDN
    refuses unknown clients, so we fetch the file ourselves.
    """
    origin = "{0.scheme}://{0.netloc}".format(urlparse(url))
    if origin not in cache:
        parser = urllib.robotparser.RobotFileParser()
        try:
            request = urllib.request.Request(origin + "/robots.txt", headers={"User-Agent": UA})
            with urllib.request.urlopen(request, timeout=12) as response:
                parser.parse(response.read().decode("utf-8", "replace").splitlines())
            cache[origin] = parser
        except urllib.error.HTTPError as error:
            cache[origin] = None if 400 <= error.code < 500 and error.code != 429 else False
        except Exception:
            cache[origin] = False
    parser = cache[origin]
    if parser is None:
        return True
    if parser is False:
        return False
    return parser.can_fetch(ROBOTS_NAME, url)


async def settle(page) -> None:
    """Scroll the whole page so lazy content and scroll-reveal animations finish."""
    await page.add_style_tag(content=STILL)
    height = await page.evaluate("document.documentElement.scrollHeight")
    for y in range(0, min(height, 16000), 700):
        await page.evaluate(f"window.scrollTo(0, {y})")
        await page.wait_for_timeout(110)
    await page.evaluate("window.scrollTo(0, 0)")
    await page.wait_for_timeout(600)


async def rate(browser, original, data: dict, name: str, keep_pairs: bool) -> None:
    """Rebuild every section on a blank page and score it against the original screenshot."""
    sections = data["sections"]
    blocks = [f'<div data-s="{i}" style="display:flow-root">{s["html"]}</div>' for i, s in enumerate(sections)]
    document = wrap(blocks, data["theme"]).replace("</head>", SOLID + "</head>")
    blank = await browser.new_page(viewport={"width": 1440, "height": 900})
    try:
        await blank.set_content(document, wait_until="networkidle", timeout=30_000)
        await blank.wait_for_timeout(300)
        boxes = await blank.evaluate(
            "[...document.querySelectorAll('[data-s]')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.top + scrollY), Math.round(r.height)]; })"
        )
        rebuilt = open_bytes(await blank.screenshot(full_page=True, type="jpeg", quality=70))
    finally:
        await blank.close()
    for i, (section, (top, height)) in enumerate(zip(sections, boxes)):
        rect = section["rect"]
        if height < 4 or rect["y"] + rect["h"] > original.height or top + height > rebuilt.height + 2:
            section["fidelity"] = None  # beyond what a screenshot can hold: cannot be checked
            continue
        before = original.crop((0, rect["y"], min(1440, original.width), rect["y"] + rect["h"]))
        after = rebuilt.crop((0, top, 1440, top + height))
        section["fidelity"] = score(before, after)
        section["rebuilt_height"] = height
        if keep_pairs:
            PAIRS.mkdir(parents=True, exist_ok=True)
            pair_sheet(before, after).save(PAIRS / f"{section['fidelity']:.2f}__{name}__{i:02d}_{section['kind']}.jpg", quality=72)


async def capture_page(context, url: str, check: bool) -> dict | None:
    page = await context.new_page()
    try:
        response = await page.goto(url, wait_until="domcontentloaded", timeout=35_000)
        if response is None or response.status >= 400:
            return None
        try:
            await page.wait_for_load_state("networkidle", timeout=8_000)
        except Exception:
            pass  # pages with long-polling never go idle
        await settle(page)
        shot = await page.screenshot(full_page=True, type="jpeg", quality=70)
        data = await page.evaluate(DISTILL)
        data["links"] = await page.evaluate(
            "[...document.querySelectorAll('header a[href], nav a[href]')].map(a => a.href).filter(h => h.startsWith(location.origin))"
        )
        name = slug(url)
        # Keep before/after pairs for one page in twelve, to see what the scores mean.
        keep_pairs = check or zlib.crc32(name.encode()) % 12 == 0
        await rate(context.browser, open_bytes(shot), data, name, keep_pairs)
        if check:
            CHECK.mkdir(parents=True, exist_ok=True)
            (CHECK / f"{name}.original.jpg").write_bytes(shot)
            document = wrap([s["html"] for s in data["sections"]], data["theme"])
            (CHECK / f"{name}.html").write_text(document)
            blank = await context.browser.new_page()
            try:
                await screenshot(blank, document, CHECK / f"{name}.rebuilt.jpg")
            finally:
                await blank.close()
        return data
    finally:
        await page.close()


async def capture_site(browser, url: str, robots: dict, check: bool, pages_per_site: int) -> int:
    saved = 0
    context = await browser.new_context(viewport={"width": 1440, "height": 900}, user_agent=UA, locale="en-US")
    try:
        queue = [url]
        seen = set()
        while queue and saved < pages_per_site:
            target = queue.pop(0)
            if target in seen:
                continue
            seen.add(target)
            out = RAW / f"{slug(target)}.json"
            if out.exists() and not check:
                saved += 1
                continue
            if not await asyncio.to_thread(allowed, target, robots):
                print(f"  robots.txt says no: {target}")
                continue
            try:
                data = await asyncio.wait_for(capture_page(context, target, check), timeout=90)
            except Exception as error:  # timeouts, bot walls, navigation aborts
                print(f"  failed {target}: {str(error).splitlines()[0][:110]}")
                continue
            if not data or len(data["sections"]) < 2:
                print(f"  nothing usable at {target}")
                continue
            if not seen - {target}:  # first page: queue a couple of its main inner pages
                extra = []
                for link in data.pop("links", []):
                    clean = link.split("#")[0].split("?")[0].rstrip("/")
                    if WANTED.search(clean) and clean not in extra and clean != target.rstrip("/"):
                        extra.append(clean)
                queue.extend(sorted(extra, key=lambda u: 0 if "pricing" in u else 1)[: pages_per_site - 1])
            data.pop("links", None)
            RAW.mkdir(parents=True, exist_ok=True)
            out.write_text(json.dumps(data, ensure_ascii=False))
            scores = [s["fidelity"] for s in data["sections"] if s.get("fidelity") is not None]
            good = sum(1 for x in scores if x >= 0.75)
            print(f"  ok {target}: {len(data['sections'])} sections, {good} faithful")
            saved += 1
    finally:
        await context.close()
    return saved


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", help="a URL, or a text file with one URL per line")
    parser.add_argument("--limit", type=int, default=0, help="only the first N sites")
    parser.add_argument("--pages", type=int, default=3, help="pages per site, home page included")
    parser.add_argument("--jobs", type=int, default=4, help="sites loaded at once")
    parser.add_argument("--check", action="store_true", help="save original and rebuilt screenshots to data/check/")
    args = parser.parse_args()

    if args.source.startswith("http"):
        sites = [args.source]
    else:
        lines = Path(args.source).read_text().splitlines()
        sites = [line.split("#")[0].strip() for line in lines]
        sites = [s if s.startswith("http") else f"https://{s}" for s in sites if s]
    if args.limit:
        sites = sites[: args.limit]

    robots: dict = {}
    gate = asyncio.Semaphore(args.jobs)
    total = 0
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel="chrome", headless=True)

        async def run(site: str) -> None:
            nonlocal total
            async with gate:
                print(site)
                total += await capture_site(browser, site, robots, args.check, args.pages)

        await asyncio.gather(*(run(site) for site in sites))
        await browser.close()
    print(f"\n{total} pages saved from {len(sites)} sites -> {RAW}")


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
