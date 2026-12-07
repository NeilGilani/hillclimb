// A stand-in "model" that needs no network. It only reshuffles the current
// text with stock phrasings, so it is useful for tests, demos and wiring
// checks, and useless for real optimization. The dashboard says so when it is
// the active provider.

const PATTERNS = [
  [(t) => `${t} — in minutes`, 'Adds a speed promise to test whether time-to-value is the blocker.'],
  [(t) => `Finally: ${lower(t)}`, 'Frames the offer as overdue relief to test an emotional hook.'],
  [(t) => `${t}. No strings attached.`, 'Removes perceived risk to test whether commitment is the blocker.'],
  [(t) => `Ready? ${t}`, 'Opens with a direct question to test a conversational tone.'],
  [(t) => `${t} today`, 'Adds immediacy to test whether a time cue lifts action.'],
  [(t) => `The simple way to ${lower(t)}`, 'Leads with ease to test simplicity as the main benefit.'],
  [(t) => `${t} — see how`, 'Adds a curiosity cue to test a softer call to action.'],
  [(t) => `Why wait? ${t}`, 'Challenges hesitation directly to test urgency without a deadline.'],
];

function lower(text) {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export function createMock() {
  let cursor = 0;
  return {
    name: 'mock',
    model: 'canned-rewrites',
    async complete({ user }) {
      const payload = JSON.parse(user.slice(user.indexOf('{')));
      const base = String(payload.current_text || '').replace(/[.!]+$/, '');
      const variants = [];
      // Offer more than asked for; the validator drops any that were already tried.
      for (let i = 0; i < PATTERNS.length; i++) {
        const [rewrite, rationale] = PATTERNS[(cursor + i) % PATTERNS.length];
        variants.push({ content: rewrite(base), rationale });
      }
      cursor += payload.variants_wanted || 1;
      return JSON.stringify({ variants });
    },
  };
}
