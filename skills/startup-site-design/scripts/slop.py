#!/usr/bin/env python3
"""Count the stock parts on a rendered page.

    python slop.py page.html
    python slop.py page.html https://example.com --json

Opens each page in a browser and looks at what is actually drawn (computed
styles, not class names), so it works on Tailwind, plain CSS or a live site.
Each check corresponds to entries in references/slop-patterns.md, the list of
parts that make a page read as generated. It reports which are present and
where, so they can be taken out.

It sees 51 of the most visual patterns. The list has 801;
the rest (copy, structure, mock product screens) need reading against the list
by eye. A low count is necessary, not sufficient.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

# key -> the wording used in references/slop-patterns.md
NAMES = {
    "gradient_text": "gradient text fill / gradient-filled headline",
    "gradient_area": "full-bleed gradient hero / mesh gradient background / gradient band",
    "gradient_button": "gradient-filled CTA",
    "gradient_card": "gradient card surface / gradient feature card",
    "blur_blob": "blurred gradient blobs / gradient blur orb / ambient glow",
    "glass": "glassmorphism panel / sticky glass navbar (backdrop blur)",
    "canvas_bg": "animated background (canvas or video behind the content)",
    "pattern_bg": "dot-grid / thin-line grid / stripe pattern background",
    "pill_button": "large pill-shaped button",
    "pill_badge": "small pill badges / pill-shaped announcement / tag chips",
    "eyebrow": "tiny uppercase eyebrow / wide letter-spaced labels",
    "mono_label": "monospaced eyebrow labels / tiny mono caption",
    "big_radius": "large rounded corner radius / rounded feature card",
    "soft_shadow": "soft ambient shadow / soft-shadow card",
    "color_shadow": "colored shadow under CTA / glow",
    "border_cards": "bordered feature card / subtle 1px card border (three or more)",
    "card_grid": "three-column feature grid / icon-and-text card row",
    "bento": "bento-grid card / grid with one oversized tile",
    "dual_cta": "dual CTA button pair",
    "arrow_cta": "button with trailing arrow / text link with arrow",
    "sticky_nav": "sticky or fixed navbar",
    "centered_h1": "centered headline / full-screen centered hero",
    "tight_tracking": "tight negative tracking on headings",
    "thin_display": "thin-weight display headline",
    "split_heading": "split-color headline / highlighted keyword",
    "italic_accent": "italic serif accent phrase",
    "huge_type": "oversized display type / giant numeral (88px or more)",
    "infinite_motion": "slow floating animation / pulsing glow / looping decoration",
    "scroll_reveal": "fade-in or slide-up on scroll",
    "hover_lift": "hover-lift card / button hover motion",
    "sticky_story": "sticky section storytelling",
    "logo_row": "customer logo row / logo marquee",
    "icon_tile": "icon inside rounded square or coloured circle",
    "emoji": "emoji used as icons",
    "sparkle": "sparkle icon motif / AI sparkle badge",
    "device_frame": "phone mockup / browser-window mockup",
    "tilted": "floating or tilted screenshot composition",
    "dark_band": "edge-to-edge dark band on a light page (or the reverse)",
    "footer_columns": "multi-column sitemap footer",
    "stars": "star-rating summary",
    "avatar_stack": "user avatar stack",
    "status_dot": "status dot indicators / live badge",
    "checklist": "checkmark feature list",
    "pricing_tiers": "pricing plan cards / most-popular badge",
    "accordion": "FAQ accordion",
    "testimonial": "testimonial quote card",
    "trusted_by": "trusted-by headline",
    "reassurance": "no-credit-card note / microcopy under the CTA",
    "numbered_steps": "numbered process steps (01, 02, 03)",
    "stat_row": "metric stat cards / row of big numbers",
    "muted_text": "muted secondary copy (grey text for body copy)",
}

PROBE = r"""
() => {
  const vw = innerWidth, vh = innerHeight;
  const R = new Map(), S = new Map();
  const rect = (e) => R.get(e) || (R.set(e, e.getBoundingClientRect()), R.get(e));
  const cs = (e) => S.get(e) || (S.set(e, getComputedStyle(e)), S.get(e));
  const els = [...document.body.querySelectorAll('*')].filter((e) => !/^(SCRIPT|STYLE|NOSCRIPT|BR|OPTION)$/.test(e.tagName) && rect(e).width > 0 && rect(e).height > 0);
  const px = (v) => parseFloat(v) || 0;
  const rgb = (c) => { const n = (c.match(/-?[\d.]+/g) || []).map(Number); return /^rgb/.test(c) ? n : null; };
  const bg = (e) => { const c = rgb(cs(e).backgroundColor); return c && (c.length < 4 || c[3] > 0.08) ? c : null; };
  const lum = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  const sat = (c) => { const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]); return mx ? (mx - mn) / mx : 0; };
  const grad = (e) => /gradient\(/.test(cs(e).backgroundImage);
  const own = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
  const text = (e) => (e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim();
  const radius = (e) => px(cs(e).borderTopLeftRadius);
  const border = (e) => px(cs(e).borderTopWidth) > 0 && cs(e).borderTopStyle !== 'none';
  const label = (e) => `<${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}> ${text(e).slice(0, 48)}`;
  const hits = {};
  const hit = (k, e) => { (hits[k] = hits[k] || []).push(e ? label(e) : ''); };
  const pageBg = (() => { for (const e of [document.body, document.documentElement]) { const c = bg(e); if (c) return c; } return [255, 255, 255]; })();
  const pageDark = lum(pageBg) < 0.4;
  const buttonish = (e) => /^(A|BUTTON)$/.test(e.tagName) && (bg(e) || grad(e) || border(e)) && rect(e).height >= 26 && rect(e).height <= 84 && rect(e).width < 420 && text(e).length > 0 && text(e).length < 40;
  const headings = els.filter((e) => /^H[12]$/.test(e.tagName));
  const h1 = els.find((e) => e.tagName === 'H1');
  const bodyText = [];

  for (const e of els) {
    const s = cs(e), r = rect(e), t = own(e), fs = px(s.fontSize), rad = radius(e);
    const clip = s.webkitBackgroundClip || s.backgroundClip;
    if (clip === 'text' && grad(e)) hit('gradient_text', e);
    else if (grad(e)) {
      const size = s.backgroundSize.split(',')[0].match(/[\d.]+px/g);
      if (/repeating-/.test(s.backgroundImage) || (size && px(size[0]) <= 96 && r.width > 300)) hit('pattern_bg', e);
      else if (buttonish(e)) hit('gradient_button', e);
      else if (r.width >= vw * 0.6 && r.height >= 240) hit('gradient_area', e);
      else if (r.width >= 140 && r.height >= 100 && r.width < vw * 0.6) hit('gradient_card', e);
    }
    const blur = (s.filter.match(/blur\(([\d.]+)px/) || [])[1];
    if (blur && +blur >= 16 && r.width > 80) hit('blur_blob', e);
    if (s.backdropFilter && s.backdropFilter !== 'none') hit('glass', e);
    if ((e.tagName === 'CANVAS' || e.tagName === 'VIDEO') && r.width >= vw * 0.45 && (s.position === 'absolute' || s.position === 'fixed')) hit('canvas_bg', e);
    if (buttonish(e)) {
      if (rad >= r.height / 2 - 1 && rad >= 12) hit('pill_button', e);
      const tt = text(e);
      if (/[→›»➜↗]\s*$/.test(tt) || (e.lastElementChild && /^(svg|I)$/i.test(e.lastElementChild.tagName) && own(e))) hit('arrow_cta', e);
    } else if (t && t.length < 34 && r.height <= 34 && r.height >= 14 && rad >= r.height / 2 - 1 && rad >= 7 && (bg(e) || border(e)) && r.width < 320 && r.width > r.height * 1.4) hit('pill_badge', e);
    if (t && t.length > 1 && t.length < 60 && fs <= 14) {
      if (s.textTransform === 'uppercase' && px(s.letterSpacing) > 0.3) hit('eyebrow', e);
      if (/mono|courier|menlo|consolas/i.test(s.fontFamily) && !e.closest('pre, code, kbd, table')) hit('mono_label', e);
    }
    if (rad >= 16 && r.width >= 200 && r.height >= 120 && (bg(e) || border(e) || grad(e) || s.boxShadow !== 'none')) hit('big_radius', e);
    if (s.boxShadow !== 'none') {
      for (const part of s.boxShadow.split(/,(?![^(]*\))/)) {
        if (/inset/.test(part)) continue;
        const c = rgb(part.match(/rgba?\([^)]*\)/)?.[0] || ''), n = (part.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) || []).map(px);
        if (!c || (c.length > 3 && c[3] < 0.03)) continue;
        if (n[2] >= 18) { hit(sat(c) > 0.35 ? 'color_shadow' : 'soft_shadow', e); break; }
      }
    }
    if (s.position === 'sticky' || s.position === 'fixed') {
      if (e.closest('nav, header') === e || /^(NAV|HEADER)$/.test(e.tagName)) { if (r.width > vw * 0.5) hit('sticky_nav', e); }
      else if (s.position === 'sticky' && r.height > 200 && !e.closest('nav, header, thead')) hit('sticky_story', e);
    }
    if (r.width >= 180 && r.height >= 140 && /matrix3d|rotate|perspective/.test(s.transform + e.style.transform) && s.transform !== 'none') {
      const m = s.transform.match(/matrix\(([^)]+)\)/);
      if (/matrix3d/.test(s.transform) || (m && Math.abs(+m[1].split(',')[1]) > 0.01)) hit('tilted', e);
    }
    if (r.width >= 5 && r.width <= 11 && Math.abs(r.width - r.height) < 1.5 && rad >= r.width / 2 - 0.5 && bg(e) && !e.children.length) {
      const sibs = [...e.parentElement.children].filter((x) => Math.abs(rect(x).width - r.width) < 1.5 && Math.abs(rect(x).height - r.height) < 1.5);
      if (sibs.length >= 3) { if (sibs[0] === e) hit('device_frame', e.parentElement); } else hit('status_dot', e.parentElement);
    }
    if (rad >= 22 && px(s.borderTopWidth) >= 5 && r.height > r.width * 1.5 && r.width > 120) hit('device_frame', e);
    if (r.width >= 24 && r.width <= 72 && Math.abs(r.width - r.height) < 3 && rad >= 5 && (bg(e) || grad(e)) && (e.querySelector('svg, img') || /\p{Extended_Pictographic}/u.test(text(e))) && !buttonish(e)) {
      const c = bg(e); if (grad(e) || (c && Math.abs(lum(c) - lum(pageBg)) > 0.03)) hit('icon_tile', e);
    }
    if (t && /\p{Extended_Pictographic}/u.test(t) && !/[✓✔×✕©®™]/.test(t)) hit(/✨|🪄|⭐/.test(t) ? 'sparkle' : 'emoji', e);
    if (t && /[★⭐]{3,}/.test(t)) hit('stars', e);
    if (fs >= 88 && ((t && t.length > 1) || (e.tagName === 'INPUT' && e.value))) hit('huge_type', e);
    if (t && t.length > 60 && fs >= 13 && fs <= 22) bodyText.push(e);
    if (s.display === 'grid' || s.display === 'flex') {
      const kids = [...e.children].filter((k) => rect(k).width > 120 && rect(k).height > 90);
      if (kids.length >= 3) {
        const rows = new Map(); kids.forEach((k) => { const y = Math.round(rect(k).top / 12); rows.set(y, (rows.get(y) || []).concat(k)); });
        const row = [...rows.values()].find((g) => g.length >= 3);
        const boxed = kids.filter((k) => bg(k) || border(k) || grad(k) || cs(k).boxShadow !== 'none');
        if (row) {
          const w = row.map((k) => rect(k).width), same = Math.max(...w) - Math.min(...w) < 6;
          const withHeading = row.filter((k) => k.querySelector('h2, h3, h4, strong, b, dt') && text(k).length < 400);
          if (same && withHeading.length >= 3 && !e.closest('footer, table')) hit('card_grid', e);
          const nums = row.filter((k) => /^[\s$€£]?[\d.,]+\s?[%+xkKMB]?/.test(text(k)) && text(k).length < 90);
          if (nums.length >= 3 && !e.closest('table')) hit('stat_row', e);
        }
        if (s.display === 'grid' && boxed.length >= 3) {
          const spans = new Set(boxed.map((k) => Math.round(rect(k).width / 40)));
          const tall = new Set(boxed.map((k) => Math.round(rect(k).height / 40)));
          if (spans.size >= 2 && rows.size >= 2 || (tall.size >= 2 && spans.size >= 2)) hit('bento', e);
        }
        if (boxed.length >= 3 && boxed.filter((k) => border(k) && radius(k) >= 6 && px(cs(k).borderTopWidth) <= 1.5).length >= 3) hit('border_cards', e);
        const priced = kids.filter((k) => /[$€£]\s?\d+/.test(text(k)) && /\/\s?(mo|month|yr|year|seat|user)|per (month|seat|user)/i.test(text(k)));
        if (priced.length >= 2) hit('pricing_tiers', e);
      }
      const logos = [...e.children].filter((k) => { const g = k.matches('img, svg') ? k : k.querySelector('img, svg'); return g && rect(k).height <= 72 && rect(k).width <= 240 && text(k).length < 24; });
      if (logos.length >= 4 && logos.length >= e.children.length * 0.7 && !e.closest('nav, header, footer, a, button, table')) hit('logo_row', e);
      const btns = [...e.children].filter(buttonish);
      if (btns.length === 2 && e.children.length <= 3) hit('dual_cta', e);
      const round = [...e.children].filter((k) => rect(k).width >= 20 && rect(k).width <= 56 && radius(k) >= rect(k).width / 2 - 1 && Math.abs(rect(k).width - rect(k).height) < 2);
      if (round.length >= 3 && round.slice(1).some((k) => px(cs(k).marginLeft) < 0)) hit('avatar_stack', e);
    }
    if (/^(SECTION|FOOTER|DIV|ASIDE)$/.test(e.tagName) && r.width >= vw * 0.98 && r.height >= 160) {
      const c = bg(e); if (c && (lum(c) < 0.25) !== pageDark && Math.abs(lum(c) - lum(pageBg)) > 0.5) hit('dark_band', e);
    }
    if (e.tagName === 'BLOCKQUOTE' || (t && /^[“"].{40,}[”"]$/.test(t))) hit('testimonial', e);
    if (t && /^trusted by|^loved by|teams? (at|from) |^backed by|^as seen/i.test(t)) hit('trusted_by', e);
    if (t && /no credit card|cancel any ?time|free (for )?\d+[- ]day|setup in \d+ minutes?/i.test(t)) hit('reassurance', e);
    if (t && /^0[1-9]$/.test(t)) hit('numbered_steps', e);
    if (t && /most popular|recommended|best value/i.test(t) && t.length < 24) hit('pricing_tiers', e);
  }

  if (h1) {
    const s = cs(h1), fs = px(s.fontSize);
    if (s.textAlign === 'center' || (Math.abs(rect(h1).left + rect(h1).width / 2 - vw / 2) < 8 && rect(h1).width < vw * 0.8 && rect(h1).left > vw * 0.12)) hit('centered_h1', h1);
    if (fs >= 40 && +s.fontWeight <= 300) hit('thin_display', h1);
  }
  for (const h of headings) {
    const s = cs(h);
    if (px(s.letterSpacing) < -0.2) hit('tight_tracking', h);
    for (const k of h.querySelectorAll('span, em, i, b, strong, mark')) {
      if (!text(k)) continue;
      const ks = cs(k);
      if (ks.color !== s.color || ks.backgroundImage !== 'none' || bg(k)) hit('split_heading', h);
      if (ks.fontStyle === 'italic' && ks.fontFamily !== s.fontFamily) hit('italic_accent', h);
    }
  }
  if (bodyText.length >= 3) {
    const base = rgb(cs(document.body).color) || [0, 0, 0];
    const muted = bodyText.filter((e) => { const c = rgb(cs(e).color); return c && Math.abs(lum(c) - lum(base)) > 0.18; });
    if (muted.length >= bodyText.length * 0.5) hit('muted_text', muted[0]);
  }
  const loops = document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().iterations === Infinity && a.effect.target && rect(a.effect.target).width > 0);
  for (const a of loops.slice(0, 6)) hit('infinite_motion', a.effect.target);
  for (const e of els) {
    if (rect(e).top > vh && +cs(e).opacity < 0.05 && text(e).length > 8 && !e.closest('[hidden], dialog, [role=dialog], [aria-hidden=true]') && +cs(e.parentElement).opacity > 0.05) hit('scroll_reveal', e);
  }
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of rules || []) {
      if (rule.selectorText && /:hover/.test(rule.selectorText) && /translate|scale\(/.test(rule.style?.transform || rule.style?.translate || rule.style?.scale || '')) { hits.hover_lift = (hits.hover_lift || []).concat(rule.selectorText.slice(0, 60)); }
    }
  }
  if (!hits.hover_lift && [...document.querySelectorAll('[class*="hover:-translate"], [class*="hover:scale"]')].length) hit('hover_lift', document.querySelector('[class*="hover:-translate"], [class*="hover:scale"]'));
  const footer = document.querySelector('footer');
  if (footer && [...footer.querySelectorAll('ul, ol, nav, [class*=col]')].filter((u) => u.querySelectorAll('a').length >= 3).length >= 3) hit('footer_columns', footer);
  const checks = [...document.querySelectorAll('li')].filter((li) => /^[✓✔]/.test(text(li)) || (li.firstElementChild && li.firstElementChild.matches('svg, img, span:empty, i') && rect(li.firstElementChild).width <= 26));
  if (checks.length >= 3) hit('checklist', checks[0]);
  if (document.querySelectorAll('details').length >= 3 || document.querySelectorAll('[aria-expanded]').length >= 4) hit('accordion', document.querySelector('details, [aria-expanded]'));
  return hits;
}
"""


def probe(page) -> dict:
    return page.evaluate(PROBE)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("targets", nargs="+", help="HTML files or URLs")
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--wait", type=int, default=800, help="ms to let the page settle")
    args = parser.parse_args()
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sys.exit("Needs the `playwright` package (pip install playwright). Without it, read the page against references/slop-patterns.md by eye.")

    results = {}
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
        for target in args.targets:
            url = target if target.startswith(("http://", "https://")) else Path(target).resolve().as_uri()
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            try:
                page.goto(url, wait_until="domcontentloaded", timeout=45_000)
                page.wait_for_timeout(args.wait)
                results[target] = probe(page)
            except Exception as error:  # a page that will not load should not stop the rest
                results[target] = {"error": [str(error).splitlines()[0]]}
            page.close()
        browser.close()

    if args.json:
        print(json.dumps(results, indent=1))
        return
    for target, hits in results.items():
        if "error" in hits:
            print(f"{target}: could not load ({hits['error'][0]})\n")
            continue
        print(f"{target}: {len(hits)} of {len(NAMES)} stock parts present")
        for key in NAMES:
            if key in hits:
                where = next((w for w in hits[key] if w), "")
                print(f"  - {NAMES[key]}  ×{len(hits[key])}" + (f"   e.g. {where}" if where else ""))
        print()
    print("Each line is something a reader has seen on a thousand generated pages. Take out what the page can live without;\nkeep one only if you can say what it does for this product that nothing plainer would.")


if __name__ == "__main__":
    main()
