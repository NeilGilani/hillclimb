#!/usr/bin/env python3
"""Read the words on a page the way a visitor does, and point at the ones that sound generated.

    python3 copy.py page.html            (a file or a URL)

It prints the copy in reading order, then every phrase that matches a known tell, with the reason.
A clean report does not mean the copy is good. It means the obvious tells are gone; then read it aloud.
"""
import re, sys, pathlib

WORDS = {
    "empty praise": r"\b(seamless(ly)?|effortless(ly)?|powerful|robust|intuitive|innovative|cutting[- ]edge|state[- ]of[- ]the[- ]art|world[- ]class|best[- ]in[- ]class|next[- ]gen(eration)?|game[- ]chang\w+|revolution\w+|blazing(ly)?[- ]fast|lightning[- ]fast|frictionless|hassle[- ]free|enterprise[- ]grade|mission[- ]critical|future[- ]proof|comprehensive|holistic|magical?|delight(ful|s)?|stunning|beautiful(ly)?|vibrant|smart(er)?|intelligent(ly)?)\b",
    "a verb that sells instead of says": r"\b(unlock(s|ed|ing)?|unleash\w*|elevate[sd]?|empower\w*|supercharge[sd]?|streamline[sd]?|reimagine[sd]?|transform(s|ed|ing)? (your|the|how)|leverage[sd]?|harness(es|ed|ing)?|boost(s|ed|ing)?|accelerate[sd]?|optimi[sz]e[sd]?|maximi[sz]e[sd]?|foster(s|ed|ing)?|navigate[sd]?|ensure[sd]?|drive[s]? (growth|results|value|revenue))\b",
    "a word people write and nobody says": r"\b(delve[sd]?|tapestry|landscape|realm|testament|journey|ecosystem|paradigm|synergy|solutions?|crucial|pivotal|meticulous(ly)?|underscore[sd]?|ever[- ]evolving|fast[- ]paced|actionable|data[- ]driven|end[- ]to[- ]end|all[- ]in[- ]one|one[- ]stop|at scale|bespoke|curated|crafted|tailored)\b",
    "a stock phrase": r"(take .{1,30} to the next level|the future of|built for the modern|peace of mind|single source of truth|say goodbye to|in today'?s|in a world where|stay ahead|just works|look no further|we believe|our mission|on a mission|whether you'?re|here'?s the thing|the result\?|the best part\?|AI[- ]powered|powered by AI)",
    "an opener from an advert": r"^(imagine|meet|introducing|welcome to|ready to|tired of|say hello to|discover|experience|unlock|get ready)\b",
}
SHAPES = [
    ("\"not X, but Y\" (say Y)", r"\b(not just|not only|isn'?t just|more than just|more than a)\b|\bit'?s not\b.{1,60}\bit'?s\b|\bisn'?t\b.{1,50}[.,;] it'?s\b"),
    ("\"No X. No Y. Just Z.\"", r"\bno \w+[^.]{0,25}\. no \w+|\bjust \w+\.$"),
    ("a list of three for rhythm", r"\b\w+, \w+,? and \w+\b"),
    ("three short fragments in a row", r"(^|\. )(\w+ ?\w*\. ){2}\w+ ?\w*\.$"),
    ("an em dash (use a full stop or a comma)", r"—|\s–\s"),
    ("an exclamation mark", r"!"),
    ("emoji", r"[\U0001F300-\U0001FAFF☀-➿]"),
]
GENERIC_BUTTONS = {"get started", "learn more", "sign up", "sign up now", "try it now", "try now", "get started for free", "start now", "explore", "discover more", "read more", "see more", "join now", "get started today"}

GRAB = r"""
() => {
  const skip = 'script,style,noscript,pre,code,kbd,samp,table,svg,canvas,mark,select,[aria-hidden=true]';
  const out = [];
  const visible = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  for (const e of document.querySelectorAll('h1,h2,h3,h4,p,li,figcaption,blockquote,label,dt,dd,a,button,summary')) {
    if (e.closest(skip) || !visible(e)) continue;
    const kind = /^H\d$/.test(e.tagName) ? 'heading' : (e.tagName === 'A' || e.tagName === 'BUTTON') ? 'button' : 'text';
    if (kind === 'text' && e.querySelector('p,li')) continue;
    if (kind === 'button' && e.closest('p,li,h1,h2,h3,h4,figcaption,blockquote,dd')) continue;
    const c = e.cloneNode(true); c.querySelectorAll(skip).forEach(n => n.remove());
    const t = c.textContent.replace(/\s+/g, ' ').trim();
    if (t.length > 1) out.push([kind, t]);
  }
  return out;
}
"""

def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    target = sys.argv[1]
    url = target if re.match(r"https?://", target) else pathlib.Path(target).resolve().as_uri()
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sys.exit("This needs the playwright package: pip install playwright")
    with sync_playwright() as p:
        try: browser = p.chromium.launch(channel="chrome")
        except Exception:
            try: browser = p.chromium.launch()
            except Exception: sys.exit("No browser to drive. Install Google Chrome, or run: python -m playwright install chromium")
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.goto(url, wait_until="load", timeout=45_000); page.wait_for_timeout(800)
        items = page.evaluate(GRAB); browser.close()
    seen, lines = set(), []
    for kind, text in items:
        if text in seen: continue
        seen.add(text); lines.append((kind, text))
    print("THE WORDS ON THE PAGE, IN ORDER\n")
    for kind, text in lines:
        print(("# " if kind == "heading" else "[" if kind == "button" else "  ") + text + ("]" if kind == "button" else ""))
    found = []
    for kind, text in lines:
        low = text.lower()
        if kind == "button":
            if low.strip(" →>.") in GENERIC_BUTTONS: found.append((text, "a button that does not say what happens next"))
            continue
        for reason, rx in WORDS.items():
            for m in re.finditer(rx, low, flags=re.M):
                found.append((text, f"{reason}: \"{m.group(0)}\""))
        for reason, rx in SHAPES:
            if reason.startswith("a list of three") and kind != "heading" and len(text) > 90: continue
            if re.search(rx, text if "dash" in reason or "emoji" in reason else low): found.append((text, reason))
        words = len(text.split())
        if kind == "heading":
            if words > 10: found.append((text, f"a headline of {words} words (aim for 3 to 8)"))
            if text.endswith("?"): found.append((text, "a question for a headline (state the thing)"))
        else:
            for s in re.split(r"(?<=[.?!])\s+", text):
                if len(s.split()) > 28: found.append((s, f"a sentence of {len(s.split())} words (split it)"))
    print("\n" + "-" * 60)
    if not found:
        print("No known tells found. Now read it aloud: would you say each line to someone across a table?")
        return
    print(f"{len(found)} place(s) that sound generated:\n")
    for text, reason in found:
        print(f"- {reason}\n    in: {text[:150]}")
    print("\nRewrite each with a plain fact about this product. Do not swap in a synonym: the sentence is the problem, not the word.")

if __name__ == "__main__":
    main()
