"""The brief a designer gets, and the instructions the model always sees.

Training and generation both build prompts here, so the model is asked at
inference time in exactly the words it was trained on.
"""

from __future__ import annotations

SYSTEM = (
    "You are a senior web designer at a top product studio. You write one section of a web page as HTML "
    "styled with Tailwind CSS utility classes. Reply with the HTML for that section and nothing else.\n"
    "The page already sets the background colour, text colour and fonts from the brief, so only add colour "
    "where the design calls for it. `font-display` is the heading font. Use <div data-img=\"what it shows\"> "
    "for images, <span data-logo=\"name\"> for logos and <span data-icon=\"name\"> for large icons, each with "
    "its size set by classes; small icons may be inline SVG. Links use href=\"#\"."
)

KIND_NAMES = {
    "nav": "navigation bar",
    "hero": "hero",
    "logos": "customer logos",
    "features": "features",
    "pricing": "pricing",
    "testimonials": "testimonials",
    "faq": "FAQ",
    "stats": "stats",
    "signup": "sign-up",
    "cta": "closing call to action",
    "footer": "footer",
}


def _plural(n: int, word: str) -> str:
    return f"{n} {word}" if n == 1 else f"{n} {word}s"


def theme_line(theme: dict) -> str:
    parts = [
        "dark" if theme.get("dark") else "light",
        f"background {theme['bg']}",
        f"text {theme['text']}",
    ]
    if theme.get("accent"):
        parts.append(f"accent {theme['accent']}")
    body = f"body font {theme.get('font_body') or 'Inter'} ({theme.get('font_body_kind') or 'sans'})"
    parts.append(body)
    if theme.get("font_heading") and theme.get("font_heading") != theme.get("font_body"):
        parts.append(f"heading font {theme['font_heading']} ({theme.get('font_heading_kind') or 'sans'})")
    return "; ".join(parts)


def brief(kind: str, site: str, description: str, theme: dict, outline: dict) -> str:
    """The user message: what section, for whom, in what style, holding what."""
    lines = [f"Design the {KIND_NAMES.get(kind, kind)} section of a website.", ""]
    lines.append(f"Site: {site}" + (f". {description.strip()}" if description else ""))
    lines.append(f"Theme: {theme_line(theme)}")
    lines.append("Content:")
    if outline.get("headline"):
        lines.append(f"- headline: \"{outline['headline']}\"")
    if outline.get("subheads"):
        lines.append("- subheadings: " + "; ".join(f"\"{s}\"" for s in outline["subheads"][:8]))
    counts = []
    for key, word in (("buttons", "button"), ("images", "image"), ("logos", "logo"), ("icons", "icon"), ("inputs", "input field")):
        if outline.get(key):
            counts.append(_plural(outline[key], word))
    if outline.get("columns", 0) > 1:
        counts.append(f"{outline['columns']}-column grid")
    if counts:
        lines.append("- " + ", ".join(counts))
    words = outline.get("words") or 0
    if words:
        rounded = max(5, round(words / 10) * 10) if words >= 15 else words
        lines.append(f"- about {rounded} words of copy")
    return "\n".join(lines)
