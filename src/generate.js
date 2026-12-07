// Turns "here is the current copy and how past attempts performed" into new
// challenger variants. The prompt and validation live here; talking to a
// specific model lives in src/providers/.

import { cleanText, normalize } from './util.js';

export const VARIANTS_SCHEMA = {
  type: 'object',
  properties: {
    variants: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          content: { type: 'string', description: 'The replacement text, plain text only.' },
          rationale: { type: 'string', description: 'One sentence: the hypothesis this variant tests.' },
        },
        required: ['content', 'rationale'],
        additionalProperties: false,
      },
    },
  },
  required: ['variants'],
  additionalProperties: false,
};

const SYSTEM = `You write website copy variants for live conversion experiments.

You are given one piece of text on a web page (a headline, a button label, a paragraph), what the page is about, the action the site wants visitors to take, and how earlier variants performed with real visitors. Write new variants to test against the current text.

What makes a good variant:
- It tests one clear idea about why visitors would act: a different benefit, a different level of specificity, a different emotional register, less friction, a clearer next step. Each variant in your answer should test a different idea from the others.
- It learns from the results. When past variants are listed with their numbers, build on the angles that beat the control and move away from the ones that lost. Do not resubmit text that has already been tried.
- It fits the slot. Stay close to the length of the current text so the layout holds (variants over max_characters are discarded), write in the same language, and match how the element is used (a button label stays a short action, a headline stays a headline).
- It is true. Use only facts present in the current text, the page context, or the brand notes. Never invent numbers, prices, discounts, deadlines, guarantees, customer names, awards or features. A variant that converts by misleading people is a failure.
- It sounds like the brand. Follow the brand notes when they are given; otherwise match the voice of the current text.

Output plain text for each variant with no HTML, markdown, quotation marks around the text, or emoji unless the current text uses them. For each variant give a one-sentence rationale naming the idea being tested, written for the site owner who will approve it.

Respond with JSON only, in this shape: {"variants":[{"content":"...","rationale":"..."}]}`;

/** Room to say it differently, not room to break the layout: a button label stays a button label. */
export function maxVariantLength(control) {
  return Math.max(control.length * 2, control.length + 24);
}

function pct(x) {
  return x == null ? null : `${(x * 100).toFixed(1)}%`;
}

export function buildPrompt({ site, element, control, history, count }) {
  const ctx = element.context || {};
  const goal = element.goal
    ? { click: 'click on', submit: 'submit the form', url: 'reach the page', event: 'trigger the event' }[element.goal.type] +
      ` ${element.goal.value}`
    : 'not specified';

  const payload = {
    site: site.name,
    brand_notes: site.brand || undefined,
    page: {
      path: ctx.path,
      title: ctx.title,
      description: ctx.description,
      main_heading: ctx.h1,
    },
    element: {
      name: element.name,
      html_tag: ctx.tag,
      nearby_text: ctx.nearby,
    },
    conversion_goal: goal,
    current_text: control.content,
    max_characters: maxVariantLength(control.content),
    current_text_conversion_rate: control.stats && control.stats.n ? pct(control.stats.rate) : undefined,
    past_variants: history.length
      ? history.map((h) => ({
          text: h.content,
          idea: h.rationale || undefined,
          outcome: h.status,
          visitors: h.stats ? h.stats.n : 0,
          conversion_rate: h.stats && h.stats.n ? pct(h.stats.rate) : undefined,
          chance_it_beats_current: h.stats && h.stats.pBeatsControl != null ? pct(h.stats.pBeatsControl) : undefined,
        }))
      : undefined,
    variants_wanted: count,
  };

  return {
    system: SYSTEM,
    user: `Write ${count} new variant${count === 1 ? '' : 's'} for this element.\n\n${JSON.stringify(payload, null, 2)}`,
  };
}

/**
 * Clean up whatever the model returned: plain text only, sensible length,
 * nothing that has been tried before, no duplicates.
 */
export function validateVariants(raw, { control, existing, count }) {
  const list = raw && Array.isArray(raw.variants) ? raw.variants : [];
  const seen = new Set([normalize(control), ...existing.map(normalize)]);
  const maxLength = maxVariantLength(control);
  const out = [];
  for (const item of list) {
    if (!item || typeof item.content !== 'string') continue;
    const content = cleanText(item.content).replace(/^["'“”]+|["'“”]+$/g, '').trim();
    if (!content || content.length > maxLength) continue;
    const key = normalize(content);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ content, rationale: cleanText(item.rationale || '', 300) });
    if (out.length >= count) break;
  }
  return out;
}

/** Pull a JSON object out of a model reply that may have wrapped it in prose or a code fence. */
export function parseJsonReply(text) {
  const trimmed = String(text || '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error('The model did not return JSON.');
  }
}
