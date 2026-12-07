"""Turn the captured sites into the data a Claude skill ships with.

    python build_skill.py [--out conventional]

Reads data/raw/*.json (pages distilled by capture.py, each section scored for
how faithfully it rebuilds). Writes into the skill folder:

    data/sections.jsonl     real section structures, copy replaced with filler
    data/themes.json        real page themes: colours and fonts
    data/stats.json         the measurements below, machine-readable
    references/conventional.md  what these sites actually do, in numbers (below its marker)

Only sections whose rebuild matched the original are used. Text is replaced
with filler of the same shape, because the skill is meant to pass on structure
and styling, not other companies' words.
"""

from __future__ import annotations

import argparse
import colorsys
import json
import re
import statistics
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlparse

HERE = Path(__file__).parent
RAW = HERE / "data" / "raw"

LOREM = (
    "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore "
    "magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat"
).split()
# Short interface words say nothing about any one company and make a structure readable.
UI_WORDS = {
    "pricing", "docs", "blog", "log in", "login", "sign up", "sign in", "get started", "learn more", "contact sales",
    "contact", "features", "product", "products", "company", "about", "careers", "customers", "changelog", "enterprise",
    "resources", "privacy", "terms", "security", "status", "support", "community", "download", "solutions",
    "developers", "documentation", "read more", "book a demo", "start for free", "try for free", "free", "pro", "team",
    "monthly", "yearly", "annual", "faq", "legal", "help", "home", "integrations", "partners", "press", "api",
    "start free", "get a demo", "request a demo", "start building", "contact us", "see pricing", "view docs",
}
SPACING = {"px": 1}


# ---------- text -> filler ----------
_cursor = 0


def filler(text: str) -> str:
    global _cursor
    stripped = text.strip()
    if not stripped:
        return text
    if stripped.lower().strip(" .:!?→›»+") in UI_WORDS:
        return text
    lead = text[: len(text) - len(text.lstrip())]
    trail = text[len(text.rstrip()) :]
    words = []
    for i, word in enumerate(stripped.split()):
        if re.search(r"\d", word):
            words.append(re.sub(r"\d", "0", re.sub(r"[A-Za-z]{3,}", "", word)) or "00")
            continue
        if not re.search(r"[A-Za-z]", word):
            words.append(word)  # arrows, bullets, symbols
            continue
        new = LOREM[_cursor % len(LOREM)]
        _cursor += 1
        if word[0].isupper() and (i == 0 or word.isupper()):
            new = new.upper() if word.isupper() and len(word) > 1 else new.capitalize()
        tail = re.search(r"[.,:;!?]+$", word)
        words.append(new + (tail.group(0) if tail else ""))
    return lead + " ".join(words) + trail


def skeleton(html: str) -> str:
    """The same markup with the words swapped for filler and image labels blanked."""
    parts = re.split(r"(<svg\b.*?</svg>|<[^>]+>)", html, flags=re.S)
    out = []
    for part in parts:
        if part.startswith("<"):
            part = re.sub(r'(data-(?:img|logo|icon))="[^"]*"', r"\1", part)
            part = re.sub(r'placeholder="[^"]*"', 'placeholder="Lorem ipsum"', part)
            out.append(part)
        else:
            out.append(filler(part))
    return "".join(out)


# ---------- reading classes ----------
TAG = re.compile(r"<([a-z0-9]+)\b([^>]*)>")
CLASS = re.compile(r'class="([^"]*)"')
SCALE_PX = 4


def elements(html: str):
    for match in TAG.finditer(html):
        cls = CLASS.search(match.group(2))
        yield match.group(1), (cls.group(1).split() if cls else [])


def px_of(classes: list[str], prefix: str) -> float | None:
    """Pixel value of a utility like text-[56px], py-20 or pt-[72px]."""
    for c in classes:
        if not c.startswith(prefix + "-"):
            continue
        value = c[len(prefix) + 1 :]
        m = re.fullmatch(r"\[(-?[\d.]+)px\]", value)
        if m:
            return float(m.group(1))
        if re.fullmatch(r"[\d.]+", value) and prefix != "text":
            return float(value) * SCALE_PX
    return None


LEADING = {"none": 1.0, "tight": 1.25, "snug": 1.375, "normal": 1.5, "relaxed": 1.625, "loose": 2.0}
WEIGHT = {"thin": 100, "extralight": 200, "light": 300, "normal": 400, "medium": 500, "semibold": 600, "bold": 700, "extrabold": 800, "black": 900}
RADIUS = {"rounded-sm": 2, "rounded": 4, "rounded-md": 6, "rounded-lg": 8, "rounded-xl": 12, "rounded-2xl": 16, "rounded-3xl": 24}


def leading_of(classes):
    for c in classes:
        if c.startswith("leading-"):
            v = c[8:]
            if v in LEADING:
                return LEADING[v]
            m = re.fullmatch(r"\[([\d.]+)\]", v)
            if m:
                return float(m.group(1))
    return None


def tracking_of(classes):
    for c in classes:
        m = re.fullmatch(r"tracking-\[(-?[\d.]+)em\]", c)
        if m:
            return float(m.group(1))
    return None


def weight_of(classes):
    for c in classes:
        if c.startswith("font-"):
            v = c[5:]
            if v in WEIGHT:
                return WEIGHT[v]
            m = re.fullmatch(r"\[(\d+)\]", v)
            if m:
                return int(m.group(1))
    return None


def radius_of(classes, default=None):
    for c in classes:
        if c == "rounded-full":
            return 999
        if c in RADIUS:
            return RADIUS[c]
        m = re.fullmatch(r"rounded-\[([\d.]+)px\]", c)
        if m:
            return float(m.group(1))
    return default


def hue_name(hex_colour: str | None) -> str:
    if not hex_colour:
        return "none"
    r, g, b = (int(hex_colour[i : i + 2], 16) / 255 for i in (1, 3, 5))
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    if s < 0.2:
        return "neutral"
    deg = h * 360
    for limit, name in ((20, "red"), (45, "orange"), (70, "yellow"), (165, "green"), (200, "teal"), (255, "blue"), (290, "purple"), (335, "pink"), (361, "red")):
        if deg < limit:
            return name
    return "red"


def font_label(name: str) -> str:
    """Fold spelling variants together, and name the cases that are not a chosen face."""
    low = name.lower().strip()
    if low in ("ui-sans-serif", "system-ui", "-apple-system", "sans-serif", "blinkmacsystemfont", "segoe ui", "helvetica", "arial", "helvetica neue"):
        return "system sans"
    if low in ("times", "times new roman", "serif"):
        return "(set per element, not on the page)"
    clean = re.sub(r"(?i)[\s_-]*(variable|var|vf|website|web)$", "", name.strip()).strip() or name
    return "Inter" if clean.lower() == "inter" else clean


def luminance(hex_colour: str) -> float:
    r, g, b = (int(hex_colour[i : i + 2], 16) / 255 for i in (1, 3, 5))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def section_is_dark(html: str, page_dark: bool) -> bool:
    """A section can sit on its own background: judge it by that, not by the page."""
    for _, classes in list(elements(html))[:3]:
        for c in classes:
            if c.startswith("bg-white"):
                return False
            if c.startswith("bg-black"):
                return True
            m = re.fullmatch(r"bg-\[(#[0-9a-f]{6})\](?:/(\d+))?", c)
            if m and int(m.group(2) or 100) >= 60:
                return luminance(m.group(1)) < 0.3
    return page_dark


def saturated(hex_colour: str) -> bool:
    r, g, b = (int(hex_colour[i : i + 2], 16) / 255 for i in (1, 3, 5))
    _, l, s = colorsys.rgb_to_hls(r, g, b)
    return s > 0.3 and 0.12 < l < 0.9


# ---------- summarising ----------
def after_hero(order: list[str]) -> str | None:
    """The first section that follows the hero and is not navigation."""
    if "hero" not in order:
        return None
    rest = [k for k in order[order.index("hero") + 1 :] if k not in ("nav", "hero")]
    return rest[0] if rest else None


def spread(values: list[float], digits: int = 0) -> dict | None:
    """Quartiles of per-site values, so one large site cannot dominate."""
    values = sorted(v for v in values if v is not None)
    if len(values) < 8:
        return None
    q = statistics.quantiles(values, n=4)
    r = (lambda v: round(v, digits)) if digits else (lambda v: int(round(v)))
    return {"low": r(q[0]), "typical": r(q[1]), "high": r(q[2]), "sites": len(values)}


def share(flags: list[bool]) -> dict | None:
    if len(flags) < 8:
        return None
    return {"percent": round(100 * sum(flags) / len(flags)), "of": len(flags)}


def top(counter: Counter, n: int = 8) -> list:
    total = sum(counter.values()) or 1
    return [[key, round(100 * count / total)] for key, count in counter.most_common(n)]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", default=str(HERE / "conventional"))
    parser.add_argument("--min-fidelity", type=float, default=0.7, help="lowest rebuild score a library section may have")
    parser.add_argument("--stats-fidelity", type=float, default=0.6, help="lowest rebuild score counted in the measurements")
    parser.add_argument("--per-site", type=int, default=2, help="most sections of one kind taken from one site")
    args = parser.parse_args()
    out = Path(args.out)
    (out / "data").mkdir(parents=True, exist_ok=True)
    (out / "references").mkdir(parents=True, exist_ok=True)

    pages = [json.loads(p.read_text()) | {"_file": p.name} for p in sorted(RAW.glob("*.json"))]
    host_of = lambda page: urlparse(page["meta"]["url"]).netloc.removeprefix("www.")

    # per-site collections for the measurements
    site = defaultdict(lambda: defaultdict(list))
    themes, library, orders = {}, [], []
    kind_flags = defaultdict(lambda: defaultdict(list))
    font_counter, heading_font_counter, accent_counter, weights = Counter(), Counter(), Counter(), defaultdict(Counter)
    button_radius, card_radius, columns_counter, container_counter = Counter(), Counter(), Counter(), Counter()

    for page in pages:
        host = host_of(page)
        theme = page["theme"]
        is_home = page["_file"].endswith("__home.json")
        if is_home:
            themes[host] = theme
            orders.append([s["kind"] for s in page["sections"]])
        page_colours = set()
        for index, section in enumerate(page["sections"]):
            fidelity = section.get("fidelity")
            if fidelity is None or fidelity < args.stats_fidelity:
                continue
            html, kind = section["html"], section["kind"]
            els = list(elements(html))
            sizes = set()
            flags = kind_flags[kind]
            flags["centred"].append(any("text-center" in c for _, c in els))
            flags["shadow"].append("shadow-[" in html)
            flags["gradient"].append("gradient(" in html)
            flags["gradient text"].append("bg-clip-text" in html)
            flags["image"].append("data-img" in html)
            flags["eyebrow"].append(any("uppercase" in c and (px_of(c, "text") or 99) <= 14 for _, c in els))
            flags["border"].append(any(any(x.startswith("border") for x in c) for _, c in els))
            for colour in re.findall(r"(?:bg|text|border)-\[(#[0-9a-f]{6})\]", html):
                if saturated(colour):
                    page_colours.add(hue_name(colour))
            # vertical padding of the section itself: first element that sets any
            for tag, c in els[:3]:
                top_pad = px_of(c, "py") or px_of(c, "pt")
                if top_pad and top_pad >= 16:
                    site[host][f"pad:{'hero' if kind == 'hero' else 'section'}"].append(top_pad)
                    break
            for tag, c in els[:4]:
                for x in c:
                    m = re.fullmatch(r"max-w-\[(\d+)px\]", x) or re.fullmatch(r"max-w-(\dxl|xl|lg)", x)
                    if m and tag in ("div", "section"):
                        width = {"7xl": 1280, "6xl": 1152, "5xl": 1024, "4xl": 896, "3xl": 768, "2xl": 672, "xl": 576, "lg": 512}.get(m.group(1)) or int(m.group(1))
                        if 900 <= width <= 1500 and kind in ("features", "hero", "pricing", "footer", "nav"):
                            site[host]["container"].append(width)
            for tag, c in els:
                size = px_of(c, "text")
                if size:
                    sizes.add(size)
                if tag in ("h1", "h2", "h3"):
                    if size:
                        site[host][f"{tag}:size"].append(size)
                    for name, fn in (("leading", leading_of), ("tracking", tracking_of)):
                        v = fn(c)
                        if v is not None:
                            site[host][f"{tag}:{name}"].append(v)
                    w = weight_of(c)
                    if w:
                        weights[tag][w] += 1
                if tag == "p" and size and 12 <= size <= 24:
                    site[host]["p:size"].append(size)
                is_filled = any(x.startswith("bg-") and "gradient" not in x for x in c)
                has_pad = any(re.match(r"p[xy]?-", x) for x in c)
                if tag in ("a", "button") and is_filled and has_pad:
                    r = radius_of(c, 0)
                    button_radius["pill" if r >= 999 else "square (0-2px)" if r <= 2 else "4-6px" if r <= 6 else "8-10px" if r <= 10 else "12px or more"] += 1
                    if size:
                        site[host]["button:size"].append(size)
                    h = px_of(c, "h")
                    if h and 24 <= h <= 72:
                        site[host]["button:height"].append(h)
                if tag in ("div", "li", "article") and has_pad and (is_filled or any(x.startswith("border") and not re.match(r"border-[tblr]\b", x) for x in c)):
                    r = radius_of(c)
                    if r is not None and r < 999:
                        card_radius["4-6px" if r <= 6 else "8-10px" if r <= 10 else "12-14px" if r <= 14 else "16-20px" if r <= 20 else "24px or more"] += 1
                        pad = px_of(c, "p") or px_of(c, "px")
                        if pad and 8 <= pad <= 64:
                            site[host]["card:padding"].append(pad)
            if len(sizes) >= 1:
                site[host]["sizes per section"].append(len(sizes))
            if kind == "features" and 1 < section["outline"].get("columns", 0) <= 6:
                columns_counter[section["outline"]["columns"]] += 1
            if kind == "hero":
                headline = section["outline"].get("headline", "")
                if headline:
                    site[host]["hero:headline words"].append(len(headline.split()))
                site[host]["hero:words"].append(section["outline"].get("words", 0))
                site[host]["hero:buttons"].append(section["outline"].get("buttons", 0))

            # library entry
            tokens = len(html) / 3.4
            if fidelity >= args.min_fidelity and 500 <= len(html) <= 6500 and (section["outline"].get("words", 0) >= 4 or kind in ("logos", "nav")):
                library.append({
                    "id": f"{host.split('.')[0]}-{kind}-{index:02d}",
                    "kind": kind,
                    "source": host,
                    "dark": section_is_dark(html, bool(theme.get("dark"))),
                    "fidelity": fidelity,
                    "chars": len(html),
                    "height": section["rect"]["h"],
                    "outline": {k: v for k, v in section["outline"].items() if k not in ("headline", "subheads") and v},
                    "html": html,
                })
        if is_home:
            site[host]["hues per page"].append(len(page_colours))

    # ---- themes ----
    theme_rows = []
    for host, theme in sorted(themes.items()):
        if theme.get("accent") in ("#0000ee", "#0000ff", "#551a8b"):
            theme["accent"] = None  # the browser's default link colour, not a choice
        if abs(luminance(theme["bg"]) - luminance(theme["text"])) < 0.35:
            continue  # page colours are set deeper than <body>; what we read here is not the real theme
        font_counter[font_label(theme["font_body"])] += 1
        if theme["font_heading"] != theme["font_body"]:
            heading_font_counter[theme["font_heading_kind"]] += 1
        accent_counter[hue_name(theme.get("accent"))] += 1
        med = lambda key: (round(statistics.median(site[host][key])) if site[host].get(key) else None)
        theme_rows.append({
            "source": host,
            "dark": theme["dark"],
            "bg": theme["bg"],
            "text": theme["text"],
            "accent": theme.get("accent"),
            "accent_hue": hue_name(theme.get("accent")),
            "font_body": theme["font_body"],
            "font_body_kind": theme["font_body_kind"],
            "font_heading": theme["font_heading"],
            "font_heading_kind": theme["font_heading_kind"],
            "h1_px": med("h1:size"),
            "h2_px": med("h2:size"),
            "body_px": med("p:size"),
            "container_px": med("container"),
        })
    (out / "data" / "themes.json").write_text(json.dumps(theme_rows, indent=1))

    # ---- library: best few per kind per site, text replaced ----
    library.sort(key=lambda s: -s["fidelity"])
    taken, kept = Counter(), []
    for entry in library:
        key = (entry["source"], entry["kind"])
        if taken[key] >= (1 if entry["kind"] in ("nav", "footer", "logos") else args.per_site):
            continue
        taken[key] += 1
        entry["id"] = f"{entry['source'].split('.')[0]}-{entry['kind']}-{taken[key]}"
        entry["html"] = skeleton(entry["html"])
        kept.append(entry)
    kept.sort(key=lambda s: (s["kind"], s["source"]))
    with (out / "data" / "sections.jsonl").open("w") as f:
        for entry in kept:
            f.write(json.dumps(entry, ensure_ascii=False) + "\n")

    # ---- measurements ----
    def across(key, digits=0):
        return spread([statistics.median(v[key]) for v in site.values() if v.get(key)], digits)

    n_sites = len(theme_rows)
    home_orders = [o for o in orders if len(o) >= 4]
    stats = {
        "sites": n_sites,
        "pages": len(pages),
        "library_sections": len(kept),
        "dark_percent": round(100 * sum(t["dark"] for t in theme_rows) / max(1, n_sites)),
        "body_fonts": top(font_counter, 12),
        "separate_heading_font_percent": round(100 * sum(heading_font_counter.values()) / max(1, n_sites)),
        "heading_font_kinds": top(heading_font_counter),
        "accent_hues": top(accent_counter, 10),
        "hues_per_page": across("hues per page"),
        "h1_px": across("h1:size"), "h2_px": across("h2:size"), "h3_px": across("h3:size"), "body_px": across("p:size"),
        "h1_leading": across("h1:leading", 2), "h2_leading": across("h2:leading", 2),
        "h1_tracking_em": across("h1:tracking", 3), "h2_tracking_em": across("h2:tracking", 3),
        "h1_weights": top(weights["h1"]), "h2_weights": top(weights["h2"]),
        "sizes_per_section": across("sizes per section"),
        "section_padding_px": across("pad:section"), "hero_padding_px": across("pad:hero"),
        "container_px": across("container"),
        "button_radius": top(button_radius), "button_text_px": across("button:size"), "button_height_px": across("button:height"),
        "card_radius": top(card_radius), "card_padding_px": across("card:padding"),
        "feature_columns": top(columns_counter),
        "hero_headline_words": across("hero:headline words"), "hero_words": across("hero:words"), "hero_buttons": across("hero:buttons"),
        "by_kind": {kind: {name: share(v) for name, v in flags.items()} for kind, flags in kind_flags.items()},
        "sections_per_home_page": spread([len(o) for o in home_orders]),
        "second_section": top(Counter(after_hero(o) for o in home_orders if after_hero(o))),
        "pages_with": {k: round(100 * sum(k in o for o in home_orders) / max(1, len(home_orders))) for k in ("logos", "testimonials", "pricing", "faq", "stats", "cta")},
    }
    (out / "data" / "stats.json").write_text(json.dumps(stats, indent=1))
    # The numbers live under a marker in conventional.md; the text above the marker is hand-written.
    conventional = out / "references" / "conventional.md"
    head = conventional.read_text().split("<!-- measured -->")[0] if conventional.exists() else ""
    conventional.write_text(head + "<!-- measured -->\n" + report(stats))
    by_kind = Counter(e["kind"] for e in kept)
    print(f"{n_sites} sites, {len(pages)} pages -> {len(kept)} library sections {dict(by_kind)}; {len(theme_rows)} themes")
    print(f"wrote {out}")


def report(s: dict) -> str:
    def rng(key, unit="px"):
        v = s.get(key)
        return f"{v['typical']}{unit} typical, middle half {v['low']}–{v['high']}{unit}" if v else "not enough data"

    def lst(key):
        return ", ".join(f"{name} {pct}%" for name, pct in s[key])

    def pct(kind, name):
        v = s["by_kind"].get(kind, {}).get(name)
        return f"{v['percent']}%" if v else "n/a"

    lines = [
        "# What well-designed startup sites actually do",
        "",
        f"Measured from {s['pages']} pages of {s['sites']} sites (Linear, Stripe, Vercel, Resend, Ramp, Mercury and the like), "
        "read from what the browser rendered, not from their source. Each figure is the middle of the per-site values, so a "
        "large site counts once. \"Middle half\" is the 25th to 75th percentile.",
        "",
        "Use these as the range to stay inside unless the brief gives a reason to leave it. They describe habits, not rules: "
        "the point is that a page built from the usual defaults lands well outside several of them at once.",
        "",
        "## Type",
        f"- **h1 size:** {rng('h1_px')}.",
        f"- **h1 line height:** {rng('h1_leading', '')}. Large type set tight; body text is looser.",
        f"- **h1 letter spacing:** {rng('h1_tracking_em', 'em')}. Negative tracking on big headings is the norm.",
        f"- **h1 weight:** {lst('h1_weights')}.",
        f"- **h2 size:** {rng('h2_px')}; line height {rng('h2_leading', '')}; letter spacing {rng('h2_tracking_em', 'em')}; weight {lst('h2_weights')}.",
        f"- **h3 size:** {rng('h3_px')}.",
        f"- **Body text:** {rng('body_px')}.",
        f"- **Distinct font sizes in one section:** {rng('sizes_per_section', '')}.",
        f"- **Body fonts seen most:** {lst('body_fonts')}. Many are licensed faces; pick a free one of the same character.",
        f"- **A separate heading font:** {s['separate_heading_font_percent']}% of sites ({lst('heading_font_kinds')}).",
        "",
        "## Colour",
        f"- **Dark pages:** {s['dark_percent']}% of sites.",
        f"- **Accent hue:** {lst('accent_hues')}. \"none\" means no saturated colour on buttons or links at all.",
        f"- **Distinct saturated hues on a home page:** {rng('hues_per_page', '')}.",
        f"- **Sections with any gradient:** hero {pct('hero', 'gradient')}, features {pct('features', 'gradient')}. Gradient text: hero {pct('hero', 'gradient text')}.",
        f"- **Sections with any drop shadow:** features {pct('features', 'shadow')}, pricing {pct('pricing', 'shadow')}. Borders do most of the separating: features with borders {pct('features', 'border')}.",
        "",
        "## Space and layout",
        f"- **Vertical padding of a section:** {rng('section_padding_px')}. Hero: {rng('hero_padding_px')}.",
        f"- **Content width:** {rng('container_px')}.",
        f"- **Feature grids:** {', '.join(f'{c} columns {p}%' for c, p in s['feature_columns'])}.",
        f"- **Centred text:** hero {pct('hero', 'centred')}, features {pct('features', 'centred')}, closing call to action {pct('cta', 'centred')}.",
        f"- **Small uppercase label above a heading:** hero {pct('hero', 'eyebrow')}, features {pct('features', 'eyebrow')}.",
        "",
        "## Components",
        f"- **Button corners:** {lst('button_radius')}.",
        f"- **Button text:** {rng('button_text_px')}; height {rng('button_height_px')}.",
        f"- **Card corners:** {lst('card_radius')}. Card padding {rng('card_padding_px')}.",
        "",
        "## Hero",
        f"- **Headline length:** {rng('hero_headline_words', ' words')}.",
        f"- **All copy in the hero:** {rng('hero_words', ' words')}.",
        f"- **Buttons:** {rng('hero_buttons', '')}.",
        "- Hero visuals (product shots, video, 3D) are not counted here: capture drops most of them, so no figure is given.",
        "",
        "## Page",
        f"- **Sections on a home page:** {rng('sections_per_home_page', '')}.",
        f"- **Straight after the hero:** {lst('second_section')}.",
        "- **Home pages that include:** " + ", ".join(f"{k} {v}%" for k, v in s["pages_with"].items()) + ".",
        "",
    ]
    return "\n".join(lines)


if __name__ == "__main__":
    main()
