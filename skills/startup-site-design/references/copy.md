# The words

A page can look made and still read generated. Readers spot it in one sentence: the even rhythm, the adjectives nobody can check, the slogan that would fit any company. Write the way a founder explains the product to someone they respect, across a table, with no time to waste.

## How the reference sites write

- The headline says what the thing is, in three to eight plain words. A vault for agents. An arena for frontier models. Data centres at sea. No verb of promise, no adjective.
- The sentence under it says who it is for and what happens, as a fact: you pay a flat price; the agent never sees the key; one vessel covers forty turbines.
- Section headings are statements a person could disagree with or check. Two short sentences are common. Wordplay appears only when it is also literally true.
- Labels and buttons say what the thing is or what will happen: Copy, Send, Contact, Book a call, Request an invite.
- Numbers, prices, file names, commands and limits are written out. The reader is trusted to understand their own field.

## How to write it

1. **Start from the user's own words.** The brief is usually better copy than anything you will write: it is how they talk. Keep their nouns and their phrasing. Do not upgrade "rate limiter" to "traffic management platform".
2. **Say the thing.** For each sentence ask "what is the fact here?" and write only that. "Sluice shows who is being throttled, and why" is a fact. "Gain complete visibility into your traffic" is not.
3. **Use what only this product can say.** Test each line: could a competitor paste it onto their site unchanged? If yes, replace it with something true only here: a number, a file name, a limit, the order things happen in, what it does not do.
4. **Short, and uneven.** One idea a sentence. Let a long sentence sit next to a four-word one. Three sentences of the same length in a row sound like a machine.
5. **Verbs over adjectives.** "Rewrites the migration into three steps" beats "safe, reliable migrations". Cut every adjective the reader cannot check.
6. **Say the awkward true thing.** "The first hull is still in the yard." "It runs on a sample of five documents, not the live model." Nothing sounds more human than a plain admission, and it is the right thing to do anyway.
7. **Write to one person.** "You" and "your". Contractions are fine. No "users", "teams", "businesses", "organizations" where "you" works.
8. **Sentence case.** Capitals only where the direction calls for them.
9. **Buttons name the next thing that happens.** If pressing it copies a command, it says Copy.

## What gives generated copy away

Do not write any of these. `scripts/copy.py` finds most of them.

- **Empty praise:** seamless, effortless, powerful, robust, intuitive, innovative, cutting-edge, world-class, blazing fast, beautiful, smart.
- **Verbs that sell instead of say:** unlock, unleash, elevate, empower, supercharge, streamline, reimagine, transform, leverage, harness, boost, accelerate, optimize.
- **Words people write and never say:** delve, landscape, journey, ecosystem, solution, crucial, actionable, end-to-end, all-in-one, at scale, crafted, tailored.
- **"Not X, but Y."** "It's not just a database. It's a platform." Say Y.
- **"No X. No Y. Just Z."** and other three-beat lines. Lists of three adjectives or three verbs for rhythm.
- **Em dashes.** Use a full stop or a comma.
- **Questions as headlines**, and openers from adverts: Imagine, Meet, Introducing, Say goodbye to, Ready to, Tired of.
- **Stakes nobody asked about:** "In today's fast-moving world", "the future of", "take it to the next level".
- **Balanced pairs:** "Built for speed. Designed for scale." "Less noise, more signal."
- **A summary line that restates the section** at its end.
- **Exclamation marks and emoji.**

Swapping a flagged word for a synonym does not fix the sentence. A sentence built to hold "seamless" has no fact in it. Start it again from the fact.

## Before and after

| Generated | Written |
|---|---|
| Effortless zero-downtime migrations for modern teams | Postgres migrations that never take the table offline |
| Unlock real-time visibility into your API traffic | See who is being throttled, and by which rule |
| Fresh bread, reimagined. Order ahead, skip the line, reduce waste. | Order tonight. They bake it. Pick it up from 7. |
| Not just another gateway: a complete intelligence layer for your stack | One key and one endpoint for 230 models |
| Get started | Copy the command |
| We believe research should be accessible to everyone | Paste a chart summary. Get the trials within 50 miles. |
| Powerful features to supercharge your workflow | (delete the heading; show the three things) |

## Check it

```bash
python3 scripts/copy.py page.html
```

It prints the page's words in reading order, then anything that matches a tell. Fix those, then read the printed copy aloud from top to bottom. Change every line you would not say to a person. Then cut a fifth of what is left.
