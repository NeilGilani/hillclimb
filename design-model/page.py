"""Wrap generated or captured sections in a page that renders them, and screenshot it."""

from __future__ import annotations

import html
import json
from pathlib import Path

# Faces we can actually load. Sites often use licensed fonts; when the real one
# is not here we fall back to a free face of the same kind.
GOOGLE_FONTS = {
    "Inter", "Inter Tight", "Geist", "Geist Mono", "DM Sans", "DM Mono", "DM Serif Display", "Manrope",
    "Space Grotesk", "Space Mono", "IBM Plex Sans", "IBM Plex Mono", "IBM Plex Serif", "JetBrains Mono",
    "Instrument Serif", "Instrument Sans", "Fraunces", "Playfair Display", "Poppins", "Plus Jakarta Sans",
    "Figtree", "Outfit", "Sora", "Urbanist", "Lora", "Newsreader", "EB Garamond", "Roboto", "Roboto Mono",
    "Open Sans", "Work Sans", "Rubik", "Public Sans", "Schibsted Grotesk", "Bricolage Grotesque",
    "Hanken Grotesk", "Onest", "Albert Sans", "Be Vietnam Pro", "Red Hat Display", "Syne", "Unbounded",
    "Libre Baskerville", "Source Serif 4", "Source Sans 3", "Crimson Pro", "Cormorant Garamond", "Fira Code",
    "Archivo", "Lexend", "Mulish", "Nunito", "Montserrat", "Raleway", "Karla", "Barlow", "Familjen Grotesk",
    "Host Grotesk", "Funnel Display", "Gabarito", "Young Serif", "Gloock", "Libre Franklin",
}
FALLBACK = {"sans": "Inter", "serif": "Instrument Serif", "mono": "JetBrains Mono"}
STACK = {
    "sans": ["ui-sans-serif", "system-ui", "sans-serif"],
    "serif": ["ui-serif", "Georgia", "serif"],
    "mono": ["ui-monospace", "SFMono-Regular", "monospace"],
}


def _face(name: str | None, kind: str) -> str:
    return name if name in GOOGLE_FONTS else FALLBACK[kind]


def wrap(sections: list[str], theme: dict) -> str:
    """A complete HTML document for the given section markup and page theme."""
    body_kind = theme.get("font_body_kind") or "sans"
    head_kind = theme.get("font_heading_kind") or body_kind
    body_face = _face(theme.get("font_body"), body_kind)
    head_face = _face(theme.get("font_heading"), head_kind)
    faces = {body_face, head_face, FALLBACK["mono"]}
    families = "&".join(
        f"family={f.replace(' ', '+')}:wght@300;400;500;600;700" if f != "Instrument Serif" else "family=Instrument+Serif"
        for f in sorted(faces)
    )
    fonts = {kind: [FALLBACK[kind], *STACK[kind]] for kind in STACK}
    fonts[body_kind] = [body_face, *STACK[body_kind]]
    fonts["display"] = [head_face, *STACK[head_kind]]
    config = {"theme": {"extend": {"fontFamily": fonts}}}
    bg = theme.get("bg") or "#ffffff"
    text = theme.get("text") or "#111111"
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(theme.get("title", "Preview"))}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?{families}&display=swap" rel="stylesheet">
<script src="https://cdn.tailwindcss.com"></script>
<script>tailwind.config = {json.dumps(config)}</script>
<style>
  /* Stand-ins for imagery the model does not draw. */
  [data-img], [data-logo], [data-icon] {{ background: color-mix(in srgb, currentColor 9%, transparent); }}
  [data-logo], [data-icon] {{ border-radius: 6px; }}
</style>
</head>
<body class="bg-[{bg}] text-[{text}] font-{body_kind} antialiased">
{chr(10).join(sections)}
</body>
</html>
"""


async def screenshot(page, document: str, out: Path, width: int = 1440, full_page: bool = True) -> None:
    """Render a document string and save a JPEG. `page` is a Playwright page."""
    await page.set_viewport_size({"width": width, "height": 900})
    await page.set_content(document, wait_until="networkidle", timeout=30_000)
    await page.wait_for_timeout(350)
    out.parent.mkdir(parents=True, exist_ok=True)
    await page.screenshot(path=str(out), full_page=full_page, type="jpeg", quality=80)
