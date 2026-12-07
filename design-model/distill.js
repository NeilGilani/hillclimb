// Runs inside a rendered page. Turns what the browser actually painted into
// clean, self-contained HTML with Tailwind classes, one piece per page section.
//
// Production sites ship minified bundles, hashed class names and megabytes of
// framework output: useless as training text. What matters is the design the
// cascade resolved to. So we read each element's computed style, keep only the
// properties that differ from an unstyled element, and write them as Tailwind
// utilities. The result renders the same design with none of the build output.
//
// Returns { meta, theme, sections: [{ kind, html, outline, rect }] }.
(() => {
  const VW = window.innerWidth;
  const SPACING = new Set([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 72, 80, 96]);
  const MAX_W = { 320: 'xs', 384: 'sm', 448: 'md', 512: 'lg', 576: 'xl', 672: '2xl', 768: '3xl', 896: '4xl', 1024: '5xl', 1152: '6xl', 1280: '7xl' };
  const RADIUS = { 2: 'rounded-sm', 4: 'rounded', 6: 'rounded-md', 8: 'rounded-lg', 12: 'rounded-xl', 16: 'rounded-2xl', 24: 'rounded-3xl' };
  const WEIGHT = { 100: 'font-thin', 200: 'font-extralight', 300: 'font-light', 400: 'font-normal', 500: 'font-medium', 600: 'font-semibold', 700: 'font-bold', 800: 'font-extrabold', 900: 'font-black' };
  const LEADING = { 1: 'leading-none', 1.25: 'leading-tight', 1.375: 'leading-snug', 1.5: 'leading-normal', 1.625: 'leading-relaxed', 2: 'leading-loose' };
  const BLOCK = new Set(['div', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'header', 'footer', 'nav', 'main', 'article', 'aside', 'ul', 'ol', 'li', 'form', 'blockquote', 'figure', 'figcaption', 'details', 'summary', 'dl', 'dt', 'dd', 'hr', 'pre', 'address', 'img', 'svg']);
  const INLINE_BLOCK = new Set(['button', 'input', 'select', 'textarea']);
  const KEEP_TAGS = new Set([...BLOCK, ...INLINE_BLOCK, 'span', 'a', 'strong', 'em', 'b', 'i', 'code', 'small', 'label', 'sup', 'sub', 'br', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'kbd', 'mark', 'time', 'cite', 'q', 's', 'u']);
  const MEDIA = new Set(['img', 'picture', 'video', 'canvas', 'iframe', 'object', 'embed', 'model-viewer', 'lottie-player', 'dotlottie-player']);
  const SKIP = new Set(['script', 'style', 'noscript', 'template', 'link', 'meta', 'head', 'title', 'base', 'source', 'track', 'dialog']);

  const num = (v) => parseFloat(v) || 0;
  const r1 = (v) => Math.round(v * 10) / 10;
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escAttr = (s) => esc(s).replace(/"/g, '&quot;');

  // ---------- colors ----------
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const colorCache = new Map();
  /** Any CSS color string to { r, g, b, a } in sRGB. */
  function rgba(value) {
    if (colorCache.has(value)) return colorCache.get(value);
    let out = { r: 0, g: 0, b: 0, a: 0 };
    const m = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(value);
    if (m) {
      out = { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] };
    } else if (value && value !== 'transparent') {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000';
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      const a = d[3] / 255;
      out = a ? { r: d[0], g: d[1], b: d[2], a: Math.round(a * 100) / 100 } : out;
    }
    colorCache.set(value, out);
    return out;
  }
  const hex2 = (n) => Math.round(n).toString(16).padStart(2, '0');
  const hex = (c) => `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`;
  /** Tailwind color utility, e.g. text-[#0a0a0a] or bg-white/10. */
  function colorClass(prefix, c) {
    if (!c.a) return null;
    const h = hex(c);
    const name = h === '#ffffff' ? 'white' : h === '#000000' ? 'black' : `[${h}]`;
    const alpha = c.a < 0.995 ? `/${Math.max(5, Math.round((c.a * 100) / 5) * 5)}` : '';
    return `${prefix}-${name}${alpha}`;
  }
  const sameColor = (a, b) => Math.abs(a.r - b.r) < 2 && Math.abs(a.g - b.g) < 2 && Math.abs(a.b - b.b) < 2 && Math.abs(a.a - b.a) < 0.03;
  function luminance(c) {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function saturation(c) {
    const max = Math.max(c.r, c.g, c.b) / 255;
    const min = Math.min(c.r, c.g, c.b) / 255;
    const l = (max + min) / 2;
    return max === min ? 0 : (max - min) / (l > 0.5 ? 2 - max - min : max + min);
  }
  /** Rewrite the colors inside a gradient or shadow so the value has no spaces and stays short. */
  function compactColors(value) {
    return value.replace(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)/g, (match) => {
      const c = rgba(match);
      if (!c.a) return 'transparent';
      return c.a < 0.995 ? `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${c.a})` : hex(c);
    });
  }
  const arbitrary = (value) => value.replace(/,\s+/g, ',').replace(/\s+/g, '_');

  // ---------- lengths ----------
  function space(prefix, pxValue) {
    const v = r1(pxValue);
    if (!v) return null;
    const neg = v < 0 ? '-' : '';
    const abs = Math.abs(v);
    const units = abs / 4;
    return SPACING.has(units) ? `${neg}${prefix}-${units}` : `${neg}${prefix}-[${abs}px]`;
  }
  /** Four sides to the shortest set of utilities: p-4, or px-6 py-3, or pt-2 pb-8 ... */
  function box(prefix, t, r, b, l) {
    const out = [];
    if (t === b && l === r && t === l) return [space(prefix, t)];
    if (l === r) out.push(space(`${prefix}x`, l));
    else out.push(space(`${prefix}l`, l), space(`${prefix}r`, r));
    if (t === b) out.push(space(`${prefix}y`, t));
    else out.push(space(`${prefix}t`, t), space(`${prefix}b`, b));
    return out;
  }
  /** The value the cascade assigned, before layout: keeps `auto`, percentages and track lists. */
  function specified(el, prop) {
    try {
      const v = el.computedStyleMap().get(prop);
      return v == null ? '' : v.toString();
    } catch {
      return '';
    }
  }
  function sizeClass(prefix, value, { allowPx = true } = {}) {
    if (!value || value === 'auto' || value === 'none' || value === 'normal') return null;
    if (value === 'fit-content') return `${prefix}-fit`;
    if (value === 'max-content') return `${prefix}-max`;
    if (value === 'min-content') return `${prefix}-min`;
    let m = /^(-?[\d.]+)%$/.exec(value);
    if (m) {
      const p = +m[1];
      if (Math.abs(p - 100) < 0.5) return `${prefix}-full`;
      for (const [n, d] of [[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5]]) {
        if (Math.abs(p - (n / d) * 100) < 0.6) return `${prefix}-${n}/${d}`;
      }
      return `${prefix}-[${r1(p)}%]`;
    }
    m = /^(-?[\d.]+)px$/.exec(value);
    if (m && allowPx) {
      const v = r1(+m[1]);
      if (prefix === 'max-w' && MAX_W[v]) return `max-w-${MAX_W[v]}`;
      const units = v / 4;
      return SPACING.has(units) && units > 0 && prefix !== 'max-w' ? `${prefix}-${units}` : `${prefix}-[${v}px]`;
    }
    return null;
  }

  // ---------- visibility ----------
  function visible(el, cs, rect) {
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
    if (num(cs.opacity) < 0.05) return false;
    if (rect.width < 1 || rect.height < 1) return cs.display === 'contents';
    // Screen-reader-only text: clipped to a pixel so nobody sees it.
    if (rect.width <= 2 && rect.height <= 2 && (cs.overflow !== 'visible' || cs.clip !== 'auto' || cs.clipPath !== 'none')) return false;
    if (/inset\(50%\)/.test(cs.clipPath || '')) return false;
    if (rect.right < -40 || rect.left > VW + 40) return false; // off-canvas carousel slides, menus
    return true;
  }

  // ---------- fonts ----------
  function firstFamily(fontFamily) {
    return (fontFamily.split(',')[0] || '').trim().replace(/^["']|["']$/g, '');
  }
  const SERIF_FACE = /georgia|times|garamond|tiempos|canela|caslon|playfair|fraunces|newsreader|baskerville|lora|serif|domaine|signifier|ivar|recoleta|gt sectra|editorial/;
  /** sans, serif or mono, judged by the first face and the generic fallback at the end of the stack. */
  function fontKind(fontFamily) {
    const stack = fontFamily.toLowerCase().split(',').map((f) => f.trim().replace(/^["']|["']$/g, ''));
    const first = stack[0] || '';
    const last = stack[stack.length - 1] || '';
    if (/mono|courier|consolas|menlo/.test(first) || last === 'monospace') return 'mono';
    if (/sans/.test(first)) return 'sans';
    if (SERIF_FACE.test(first) || last === 'serif') return 'serif';
    return 'sans';
  }

  // ---------- theme: the page-level decisions every section shares ----------
  const bodyCs = getComputedStyle(document.body);
  function pageBackground() {
    for (const el of [document.body, document.documentElement]) {
      const c = rgba(getComputedStyle(el).backgroundColor);
      if (c.a > 0.5) return c;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  }
  const theme = (() => {
    const bg = pageBackground();
    const text = rgba(bodyCs.color);
    const heading = document.querySelector('h1, h2');
    const headingFamily = heading ? getComputedStyle(heading).fontFamily : bodyCs.fontFamily;
    // Accent: the most-used saturated fill on buttons and links.
    const tally = new Map();
    for (const el of document.querySelectorAll('a, button, [role=button]')) {
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 20 || cs.display === 'none') continue;
      for (const [value, weight] of [[cs.backgroundColor, 3], [cs.color, 1]]) {
        const c = rgba(value);
        if (c.a < 0.6 || saturation(c) < 0.35) continue;
        const l = luminance(c);
        if (l < 0.03 || l > 0.85) continue;
        tally.set(hex(c), (tally.get(hex(c)) || 0) + weight);
      }
    }
    const accent = [...tally.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      dark: luminance(bg) < 0.35,
      bg: hex(bg),
      text: hex(text),
      accent: accent ? accent[0] : null,
      font_body: firstFamily(bodyCs.fontFamily),
      font_body_kind: fontKind(bodyCs.fontFamily),
      font_heading: firstFamily(headingFamily),
      font_heading_kind: fontKind(headingFamily),
      _bg: bg,
      _text: text,
    };
  })();
  const displayFont = theme.font_heading !== theme.font_body ? theme.font_heading : null;

  // What an element inherits when nothing styles it: the baseline we diff against.
  const BASE = { color: theme._text, fontSize: 16, weight: 400, leading: 1.5, tracking: 0, align: 'left', family: theme.font_body_kind, display: false, upper: false, nowrap: false, italic: false, underline: false };

  // ---------- element -> classes ----------
  function classesFor(el, tag, cs, rect, inh, parentCs) {
    const c = [];
    const next = { ...inh };
    const disp = cs.display;

    // layout
    const isFlex = disp === 'flex' || disp === 'inline-flex';
    const isGrid = disp === 'grid' || disp === 'inline-grid';
    const natural = INLINE_BLOCK.has(tag) ? 'inline-block' : BLOCK.has(tag) ? 'block' : tag.startsWith('t') && ['table', 'thead', 'tbody', 'tr', 'th', 'td'].includes(tag) ? disp : 'inline';
    if (isFlex || isGrid) c.push(disp);
    else if (disp === 'contents') c.push('contents');
    else if (disp !== natural && !(disp === 'list-item') && !(disp === 'flow-root' && natural === 'block')) {
      if (['block', 'inline-block', 'inline'].includes(disp)) c.push(disp);
    }
    if (isFlex) {
      if (cs.flexDirection.startsWith('column')) c.push('flex-col');
      if (cs.flexWrap === 'wrap') c.push('flex-wrap');
    }
    if (isFlex || isGrid) {
      const jc = { center: 'justify-center', 'flex-end': 'justify-end', end: 'justify-end', 'space-between': 'justify-between', 'space-around': 'justify-around', 'space-evenly': 'justify-evenly' }[cs.justifyContent];
      if (jc) c.push(jc);
      const ai = { center: 'items-center', 'flex-start': 'items-start', start: 'items-start', 'flex-end': 'items-end', end: 'items-end', baseline: 'items-baseline' }[cs.alignItems];
      if (ai) c.push(ai);
      const rg = num(cs.rowGap);
      const cg = num(cs.columnGap);
      if (rg === cg) c.push(space('gap', rg));
      else c.push(space('gap-x', cg), space('gap-y', rg));
    }
    if (isGrid) {
      const tracks = cs.gridTemplateColumns.split(/\s+(?![^(]*\))/).filter((t) => t && t !== 'none');
      const sizes = tracks.map(num);
      if (tracks.length > 1) {
        const even = sizes.every((s) => Math.abs(s - sizes[0]) < 2);
        if (even) c.push(tracks.length <= 12 ? `grid-cols-${tracks.length}` : `grid-cols-[repeat(${tracks.length},minmax(0,1fr))]`);
        else {
          const min = Math.min(...sizes.filter((s) => s > 0));
          c.push(`grid-cols-[${sizes.map((s) => `${Math.round((s / min) * 100) / 100}fr`).join('_')}]`);
        }
      }
    }
    if (parentCs) {
      const pd = parentCs.display;
      if (pd === 'flex' || pd === 'inline-flex') {
        const grow = num(cs.flexGrow);
        const shrink = num(cs.flexShrink);
        if (grow > 0) c.push(num(cs.flexBasis) === 0 && cs.flexBasis !== 'auto' ? 'flex-1' : 'grow');
        else if (shrink === 0) c.push('shrink-0');
        const basis = sizeClass('basis', specified(el, 'flex-basis'));
        if (basis && grow === 0) c.push(basis);
        const self = { center: 'self-center', 'flex-start': 'self-start', 'flex-end': 'self-end', stretch: 'self-stretch' }[cs.alignSelf];
        if (self && cs.alignSelf !== parentCs.alignItems) c.push(self);
      }
      if (pd === 'grid' || pd === 'inline-grid') {
        // Where the item sits on its parent's grid: `1 / -1`, `3 / span 8`, `span 2` ...
        const n = parentCs.gridTemplateColumns.split(/\s+(?![^(]*\))/).filter((t) => t && t !== 'none').length || 1;
        const line = (v) => (/^-?\d+$/.test(v) ? (+v < 0 ? n + 2 + +v : +v) : null);
        const spanOf = (v) => (/span\s+(\d+)/.exec(v) || [])[1];
        const start = line(cs.gridColumnStart);
        const end = line(cs.gridColumnEnd);
        let span = +(spanOf(cs.gridColumnEnd) || spanOf(cs.gridColumnStart) || 0);
        if (start != null && end != null) span = end - start;
        const spanClass = (k) => (k >= n && (start == null || start === 1) ? 'col-span-full' : k <= 12 ? `col-span-${k}` : `[grid-column:span_${k}]`);
        if (start != null && start > 1 && start <= 13) c.push(`col-start-${start}`);
        if (span > 1) c.push(spanClass(span));
      }
    }

    // box
    c.push(...box('p', num(cs.paddingTop), num(cs.paddingRight), num(cs.paddingBottom), num(cs.paddingLeft)));
    const ml = specified(el, 'margin-left');
    const mr = specified(el, 'margin-right');
    const mt = num(cs.marginTop);
    const mb = num(cs.marginBottom);
    if (ml === 'auto' && mr === 'auto') c.push('mx-auto');
    else {
      if (ml === 'auto') c.push('ml-auto');
      else c.push(space('ml', num(cs.marginLeft)));
      if (mr === 'auto') c.push('mr-auto');
      else c.push(space('mr', num(cs.marginRight)));
    }
    if (specified(el, 'margin-top') === 'auto') c.push('mt-auto');
    else c.push(space('mt', mt));
    c.push(space('mb', mb));

    const isSmall = rect.width <= 96 && rect.height <= 96;
    const w = specified(el, 'width');
    const widthClass = sizeClass('w', w, { allowPx: true });
    if (widthClass && !(widthClass === 'w-full' && (disp === 'block' || disp === 'flex' || disp === 'grid') && !(parentCs && /flex|grid/.test(parentCs.display)))) c.push(widthClass);
    const hSpec = specified(el, 'height');
    if (/px$/.test(hSpec) && (isSmall || rect.height <= 80 || INLINE_BLOCK.has(tag))) c.push(sizeClass('h', hSpec));
    else if (hSpec === '100%' && parentCs && /flex|grid/.test(parentCs.display)) c.push('h-full');
    c.push(sizeClass('max-w', specified(el, 'max-width')));
    const minH = num(specified(el, 'min-height'));
    if (minH >= 40 && minH <= 700 && /px$/.test(specified(el, 'min-height'))) c.push(`min-h-[${r1(minH)}px]`);

    // typography (inherited: only emit where it changes)
    const color = rgba(cs.color);
    const clipText = cs.webkitBackgroundClip === 'text' || cs.backgroundClip === 'text';
    if (clipText) c.push('bg-clip-text', 'text-transparent');
    else if (!sameColor(color, inh.color)) {
      c.push(colorClass('text', color));
      next.color = color;
    }
    const fs = r1(num(cs.fontSize));
    if (Math.abs(fs - inh.fontSize) > 0.2) {
      c.push(`text-[${fs}px]`);
      next.fontSize = fs;
    }
    const weight = Math.round(num(cs.fontWeight) / 50) * 50 || 400;
    if (weight !== inh.weight) {
      c.push(WEIGHT[weight] || `font-[${weight}]`);
      next.weight = weight;
    }
    const lh = cs.lineHeight === 'normal' ? 1.2 : num(cs.lineHeight) / fs;
    const lead = Math.round(lh * 20) / 20;
    if (Math.abs(lead - inh.leading) > 0.03) {
      c.push(LEADING[lead] || `leading-[${lead}]`);
      next.leading = lead;
    }
    const trackPx = cs.letterSpacing === 'normal' ? 0 : num(cs.letterSpacing);
    const trackEm = Math.round((trackPx / fs) * 1000) / 1000;
    if (Math.abs(trackEm - inh.tracking) > 0.004) {
      c.push(trackEm === 0 ? 'tracking-normal' : `tracking-[${trackEm}em]`);
      next.tracking = trackEm;
    }
    const align = { center: 'center', right: 'right', end: 'right', justify: 'justify' }[cs.textAlign] || 'left';
    if (align !== inh.align) {
      c.push(`text-${align}`);
      next.align = align;
    }
    const kind = fontKind(cs.fontFamily);
    const isDisplay = Boolean(displayFont) && firstFamily(cs.fontFamily) === displayFont;
    if (isDisplay !== inh.display || kind !== inh.family) {
      c.push(isDisplay ? 'font-display' : `font-${kind}`);
      next.display = isDisplay;
      next.family = kind;
    }
    const upper = cs.textTransform === 'uppercase';
    if (upper !== inh.upper) {
      c.push(upper ? 'uppercase' : 'normal-case');
      next.upper = upper;
    }
    const nowrap = cs.whiteSpace === 'nowrap';
    if (nowrap !== inh.nowrap) {
      c.push(nowrap ? 'whitespace-nowrap' : 'whitespace-normal');
      next.nowrap = nowrap;
    }
    const italic = cs.fontStyle === 'italic';
    if (italic !== inh.italic) {
      c.push(italic ? 'italic' : 'not-italic');
      next.italic = italic;
    }
    const underline = cs.textDecorationLine.includes('underline');
    if (underline && !inh.underline) c.push('underline');
    next.underline = underline;
    if (cs.textWrap === 'balance' || cs.textWrapStyle === 'balance') c.push('text-balance');

    // surface
    const bg = rgba(cs.backgroundColor);
    if (bg.a > 0.02) c.push(colorClass('bg', bg));
    const image = cs.backgroundImage;
    if (image && image !== 'none' && /gradient\(/.test(image) && !/url\(/.test(image)) {
      const g = arbitrary(compactColors(image));
      if (g.length <= 150) c.push(`bg-[${g}]`);
    }
    const bw = [num(cs.borderTopWidth), num(cs.borderRightWidth), num(cs.borderBottomWidth), num(cs.borderLeftWidth)];
    const bs = [cs.borderTopStyle, cs.borderRightStyle, cs.borderBottomStyle, cs.borderLeftStyle];
    const bc = [cs.borderTopColor, cs.borderRightColor, cs.borderBottomColor, cs.borderLeftColor];
    const sides = ['t', 'r', 'b', 'l'];
    const on = sides.map((_, i) => bw[i] >= 0.5 && bs[i] !== 'none' && bs[i] !== 'hidden' && rgba(bc[i]).a > 0.02);
    if (on.some(Boolean)) {
      const first = on.indexOf(true);
      const widthSuffix = (wpx) => (Math.abs(wpx - 1) < 0.3 ? '' : wpx === 2 ? '-2' : `-[${r1(wpx)}px]`);
      if (on.every(Boolean) && bw.every((x) => x === bw[0])) c.push(`border${widthSuffix(bw[0])}`);
      else sides.forEach((s, i) => on[i] && c.push(`border-${s}${widthSuffix(bw[i])}`));
      c.push(colorClass('border', rgba(bc[first])));
      if (bs[first] === 'dashed') c.push('border-dashed');
    }
    const rad = [num(cs.borderTopLeftRadius), num(cs.borderTopRightRadius), num(cs.borderBottomRightRadius), num(cs.borderBottomLeftRadius)];
    if (rad.some((x) => x > 0.5)) {
      const half = Math.min(rect.width, rect.height) / 2;
      if (rad.every((x) => x === rad[0])) {
        if (rad[0] >= 999 || (rad[0] >= half - 0.5 && half > 6)) c.push('rounded-full');
        else c.push(RADIUS[r1(rad[0])] || `rounded-[${r1(rad[0])}px]`);
      } else c.push(`rounded-[${rad.map((x) => `${r1(x)}px`).join('_')}]`);
      if (cs.overflow === 'hidden' || cs.overflow === 'clip') c.push('overflow-hidden');
    }
    if (cs.boxShadow && cs.boxShadow !== 'none') {
      const shadow = arbitrary(compactColors(cs.boxShadow).replace(/\b0px\b/g, '0'));
      if (shadow.length <= 170) c.push(`shadow-[${shadow}]`);
    }
    const opacity = num(cs.opacity);
    if (opacity < 0.97) c.push(`opacity-${Math.max(5, Math.round((opacity * 100) / 5) * 5)}`);
    if (/blur\(/.test(cs.backdropFilter || '')) c.push('backdrop-blur-md');
    if ((tag === 'ul' || tag === 'ol') && cs.listStyleType !== 'none') c.push(tag === 'ol' ? 'list-decimal' : 'list-disc');

    return { classes: c.filter(Boolean), next };
  }

  // ---------- media placeholders ----------
  function placeholder(el, tag, cs, rect, visual) {
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    const label = (el.getAttribute('alt') || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().slice(0, 60);
    const keep = visual.filter((x) => /^(rounded|border|shadow|opacity|mx-auto|m[trbl]-|-?m[trbl]-|shrink-0|col-span)/.test(x));
    if (w <= 56 && h <= 56) return { tag: 'span', attrs: { 'data-icon': label }, classes: [`inline-block`, w === h ? `size-[${w}px]` : `w-[${w}px] h-[${h}px]`, 'shrink-0', ...keep.filter((x) => x !== 'shrink-0')], children: [] };
    if (h <= 72 && w <= 260) return { tag: 'span', attrs: { 'data-logo': label }, classes: ['inline-block', `w-[${w}px]`, `h-[${h}px]`, ...keep], children: [] };
    const parentW = el.parentElement ? el.parentElement.getBoundingClientRect().width : w;
    const widthClass = w >= parentW * 0.96 ? 'w-full' : `w-[${w}px]`;
    return { tag: 'div', attrs: { 'data-img': label }, classes: [widthClass, `aspect-[${w}/${h}]`, ...keep], children: [] };
  }

  function svgNode(el, cs, rect, visual) {
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (w <= 64 && h <= 64) {
      const clone = el.cloneNode(true);
      clone.querySelectorAll('title, desc, defs, style, script, mask, clipPath, filter').forEach((n) => n.remove());
      for (const n of [clone, ...clone.querySelectorAll('*')]) {
        for (const a of [...n.attributes]) {
          if (/^(class|style|id|data-|aria-|role|focusable|xmlns:|xml:)/.test(a.name) || a.name === 'width' || a.name === 'height') n.removeAttribute(a.name);
        }
      }
      // Paint is often set by CSS, not attributes: copy the resolved fill/stroke onto the root.
      const fill = rgba(cs.fill);
      const stroke = rgba(cs.stroke);
      if (!clone.getAttribute('fill')) clone.setAttribute('fill', fill.a && cs.fill !== 'none' ? 'currentColor' : 'none');
      if (!clone.getAttribute('stroke') && stroke.a && cs.stroke !== 'none') {
        clone.setAttribute('stroke', 'currentColor');
        clone.setAttribute('stroke-width', String(r1(num(cs.strokeWidth) || 1.5)));
      }
      if (!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const markup = clone.outerHTML.replace(/\s+/g, ' ').replace(/> </g, '><').replace(/(\d+\.\d{2})\d+/g, '$1');
      if (markup.length <= 700) {
        const keep = visual.filter((x) => /^(text-|opacity|shrink-0|m[trblxy]-|-m)/.test(x));
        return { raw: markup.replace(/^<svg/, `<svg class="${[w === h ? `size-[${w}px]` : `w-[${w}px] h-[${h}px]`, ...keep].join(' ')}"`) };
      }
    }
    return placeholder(el, 'svg', cs, rect, visual);
  }

  // ---------- tree walk ----------
  let budget = 0;
  function walk(el, inh, parentCs) {
    if (el.nodeType === Node.TEXT_NODE) {
      const text = el.textContent.replace(/\s+/g, ' ');
      return text.trim() ? { text } : text === ' ' ? { text: ' ' } : null;
    }
    if (el.nodeType !== Node.ELEMENT_NODE) return null;
    let tag = el.tagName.toLowerCase();
    if (SKIP.has(tag) || tag === 'br' && false) return null;
    if (tag === 'br') return { raw: '<br>' };
    const cs = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (!visible(el, cs, rect)) return null;
    if (--budget < 0) return null;

    const hasText = el.textContent.trim().length > 0;
    const out = cs.position === 'absolute' || cs.position === 'fixed';
    if (out && !hasText) return null; // decorative layers: glows, grids, background art
    if (el.getAttribute('aria-hidden') === 'true' && !MEDIA.has(tag) && tag !== 'svg' && !hasText) return null;

    const { classes, next } = classesFor(el, KEEP_TAGS.has(tag) ? tag : 'div', cs, rect, inh, parentCs);
    if (tag === 'svg') return svgNode(el, cs, rect, classes);
    if (MEDIA.has(tag)) return placeholder(el, tag, cs, rect, classes);
    if (!KEEP_TAGS.has(tag)) tag = 'div';

    const attrs = {};
    if (tag === 'a') attrs.href = '#';
    if (tag === 'input' || tag === 'textarea') {
      attrs.type = el.getAttribute('type') || 'text';
      if (el.getAttribute('placeholder')) attrs.placeholder = el.getAttribute('placeholder').slice(0, 60);
      return { tag: 'input', attrs, classes, children: [], void: true };
    }
    if (tag === 'hr') return { tag, attrs, classes, children: [], void: true };

    const children = [];
    for (const child of el.childNodes) {
      const node = walk(child, next, cs);
      if (node) children.push(node);
    }
    // A background image with nothing inside it is a picture.
    if (!children.length && /url\(/.test(cs.backgroundImage) && rect.width > 56 && rect.height > 56) return placeholder(el, 'div', cs, rect, classes);
    return { tag, attrs, classes, children };
  }

  const INLINE = new Set(['span', 'a', 'strong', 'em', 'b', 'i', 'code', 'small', 'label', 'sup', 'sub', 'kbd', 'mark', 'time', 'cite', 'q', 's', 'u']);
  const VISUAL = /^(bg-|border|shadow|rounded|w-|h-|size-|min-h|aspect|p[xytrbl]?-|grid|flex$|inline-flex|gap)/;
  /** Drop wrappers that do nothing, and leaves that show nothing. */
  function prune(node) {
    if (!node || node.text != null || node.raw) return node ? [node] : [];
    node.children = node.children.flatMap(prune);
    node.hadSpace = node.children.length > 0 && node.children.every((ch) => ch.text === ' ');
    // trim whitespace-only text at the edges
    while (node.children.length && node.children[0].text === ' ') node.children.shift();
    while (node.children.length && node.children[node.children.length - 1].text === ' ') node.children.pop();
    const plain = (node.tag === 'div' || node.tag === 'span') && !Object.keys(node.attrs).length;
    // A span holding only a space (common in highlighted code) is still a space.
    if (!node.children.length && node.hadSpace && INLINE.has(node.tag)) return [{ text: ' ' }];
    if (!node.children.length && !node.void && !Object.keys(node.attrs).length) {
      const paints = node.classes.some((x) => /^(bg-|border)/.test(x)) && node.classes.some((x) => /^(h-|w-|size-|p[xytrbl]?-)/.test(x));
      if (!paints) return [];
    }
    if (plain && !node.classes.length) return node.children;
    if (plain && node.children.length === 1 && node.children[0].tag && !node.classes.some((x) => VISUAL.test(x)) && node.tag === 'div') {
      // A div that only carries inherited text styles for one child: merge down.
      const child = node.children[0];
      const has = new Set(child.classes.map((x) => x.split('-')[0] + (x.startsWith('text-[#') || /^text-(white|black)/.test(x) ? 'c' : '')));
      child.classes = [...node.classes.filter((x) => !has.has(x.split('-')[0] + (x.startsWith('text-[#') || /^text-(white|black)/.test(x) ? 'c' : ''))), ...child.classes];
      return [child];
    }
    return [node];
  }

  function render(node) {
    if (node.text != null) return esc(node.text);
    if (node.raw) return node.raw;
    const attrs = Object.entries(node.attrs).map(([k, v]) => (v === '' ? ` ${k}` : ` ${k}="${escAttr(v)}"`)).join('');
    const cls = node.classes.length ? ` class="${node.classes.join(' ')}"` : '';
    if (node.void) return `<${node.tag}${attrs}${cls}>`;
    const allInline = node.children.every((ch) => ch.text != null || (ch.tag && INLINE.has(ch.tag)) || (ch.raw && ch.raw.startsWith('<br')));
    const inner = node.children.map(render).join(allInline ? '' : '\n');
    return allInline ? `<${node.tag}${attrs}${cls}>${inner.trim()}</${node.tag}>` : `<${node.tag}${attrs}${cls}>\n${inner}\n</${node.tag}>`;
  }

  // ---------- sections ----------
  function significant(el) {
    if (el.nodeType !== 1 || SKIP.has(el.tagName.toLowerCase())) return false;
    const cs = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (!visible(el, cs, rect) || rect.height < 40 || rect.width < VW * 0.5) return false;
    if ((cs.position === 'fixed' || cs.position === 'absolute') && !el.textContent.trim()) return false;
    return true;
  }
  /** Split the page into top-level blocks: unwrap layout wrappers, stop at real sections. */
  function expand(el, depth = 0) {
    const kids = [...el.children].filter(significant);
    const rect = el.getBoundingClientRect();
    if (!kids.length || depth > 7) return [el];
    if (kids.length === 1 && kids[0].getBoundingClientRect().height > rect.height * 0.9) return expand(kids[0], depth + 1);
    const big = kids.filter((k) => k.getBoundingClientRect().height >= 280).length;
    const isShell = el === document.body || el.tagName === 'MAIN' || rect.height > 1500;
    if (isShell && (big >= 2 || el === document.body || el.tagName === 'MAIN') && kids.length >= 2) return kids.flatMap((k) => expand(k, depth + 1));
    return [el];
  }

  /** Horizontal constraints and background of the wrappers we unwrapped, so a section still sits where it sat. */
  function shell(el) {
    const wraps = [];
    let background = null;
    for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const cs = getComputedStyle(p);
      const c = [];
      const mw = sizeClass('max-w', specified(p, 'max-width'));
      if (mw) c.push(mw);
      if (specified(p, 'margin-left') === 'auto' && specified(p, 'margin-right') === 'auto') c.push('mx-auto');
      const pl = num(cs.paddingLeft);
      const pr = num(cs.paddingRight);
      if (pl || pr) c.push(...(pl === pr ? [space('px', pl)] : [space('pl', pl), space('pr', pr)]));
      if (c.filter(Boolean).length && p !== document.body) wraps.unshift(c.filter(Boolean).join(' '));
      if (!background) {
        const bg = rgba(cs.backgroundColor);
        if (bg.a > 0.5) background = bg;
      }
    }
    return { wraps, background };
  }

  function kindOf(el, index, total, html) {
    const tag = el.tagName.toLowerCase();
    const rect = el.getBoundingClientRect();
    const text = el.innerText || '';
    const lower = text.toLowerCase();
    const top = rect.top + window.scrollY;
    if ((tag === 'footer' || el.querySelector('footer') || index === total - 1) && el.querySelectorAll('a').length >= 8 && index >= total - 2) return 'footer';
    const linkCount = el.querySelectorAll('a').length;
    if (top < 140 && rect.height < 160 && (tag === 'header' || tag === 'nav' || el.querySelector('nav') || linkCount >= 3)) return 'nav';
    if (el.querySelector('h1') && top < 1100) return 'hero';
    if ((lower.match(/\$\s?\d|€\s?\d|\/\s?mo\b|per month|per seat|\/month/g) || []).length >= 2) return 'pricing';
    if (el.querySelectorAll('details, [aria-expanded]').length >= 3 || (text.match(/\?\s*$/gm) || []).length >= 4) return 'faq';
    if (el.querySelector('blockquote, figure blockquote') || (text.match(/[“"][^”"]{40,}[”"]/g) || []).length >= 1) return 'testimonials';
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const logos = (html.match(/data-logo/g) || []).length;
    if (logos >= 4 && words < 40) return 'logos';
    if ((html.match(/<input/g) || []).length >= 1 && words < 80) return 'signup';
    if (words < 45 && (html.match(/<(a|button)\b/g) || []).length >= 1 && el.querySelector('h2, h3') && index >= total - 3) return 'cta';
    if (/\d+(\.\d+)?\s?(%|x|k|m|b|\+)/i.test(text) && words < 60 && el.querySelectorAll('h2,h3,strong,dt,dd,p').length <= 14) return 'stats';
    return 'features';
  }

  function outlineOf(el, html) {
    const pick = (sel, n) => [...el.querySelectorAll(sel)].map((h) => h.innerText.replace(/\s+/g, ' ').trim()).filter((t) => t && t.length < 140).slice(0, n);
    const text = (el.innerText || '').trim();
    return {
      headline: pick('h1, h2', 1)[0] || pick('h3', 1)[0] || '',
      subheads: pick('h3, h4', 8),
      words: text.split(/\s+/).filter(Boolean).length,
      buttons: (html.match(/<(a|button)\b[^>]*class="[^"]*(?:bg-|border)[^"]*"/g) || []).length,
      links: (html.match(/<a\b/g) || []).length,
      images: (html.match(/data-img/g) || []).length,
      logos: (html.match(/data-logo/g) || []).length,
      icons: (html.match(/<svg|data-icon/g) || []).length,
      inputs: (html.match(/<input/g) || []).length,
      columns: Math.max(0, ...(html.match(/grid-cols-(\d+)/g) || []).map((m) => +m.split('-')[2])),
    };
  }

  const roots = expand(document.body).filter(significant);
  const sections = [];
  roots.forEach((el, index) => {
    const rect = el.getBoundingClientRect();
    if (rect.height > 2600) return; // a wall of content, not a section we can teach from
    budget = 420;
    const tree = walk(el, BASE, getComputedStyle(el.parentElement || document.body));
    if (!tree || budget < 0) return;
    const pruned = prune(tree);
    if (!pruned.length) return;
    if (pruned.length === 1 && pruned[0].tag && pruned[0].tag !== 'footer' && pruned[0].tag !== 'nav' && pruned[0].tag !== 'header') pruned[0].tag = 'section';
    let html = pruned.map(render).join('\n');
    const { background } = shell(el);
    // Put the section back where it sat across the page: wrappers we unwrapped
    // (a centred container, a sidebar offset) set that, so use the measured box.
    const left = Math.round(rect.left);
    const right = Math.round(VW - rect.right);
    if (rect.width < VW - 48 && left >= 0 && right >= 0) {
      const width = sizeClass('max-w', `${Math.round(rect.width)}px`);
      const place = Math.abs(left - right) <= 24 ? 'mx-auto' : space('ml', left);
      html = `<div class="${place} ${width}">\n${html}\n</div>`;
    }
    if (background && !sameColor(background, theme._bg) && !/^<[a-z]+ class="[^"]*\bbg-/.test(html)) {
      html = `<div class="${colorClass('bg', background)}">\n${html}\n</div>`;
    }
    sections.push({
      kind: kindOf(el, index, roots.length, html),
      html,
      outline: outlineOf(el, html),
      rect: { x: Math.round(rect.left), y: Math.round(rect.top + window.scrollY), w: Math.round(rect.width), h: Math.round(rect.height) },
    });
  });

  const description = document.querySelector('meta[name="description"], meta[property="og:description"]');
  const siteName = document.querySelector('meta[property="og:site_name"]');
  const { _bg, _text, ...publicTheme } = theme;
  return {
    meta: {
      url: location.href,
      title: document.title.slice(0, 160),
      description: description ? (description.getAttribute('content') || '').slice(0, 300) : '',
      site_name: siteName ? siteName.getAttribute('content') : '',
      page_height: document.documentElement.scrollHeight,
    },
    theme: publicTheme,
    sections,
  };
})();
