# design-model

A code model fine-tuned on the design of real, well-made startup websites, so that what it generates looks like those sites and not like the average of the internet.

Generic AI pages look generic because the model writes the most likely page: stock Tailwind blues, a centred hero, three shadowed cards. This trains a small open model on a few thousand sections taken from sites people actually admire, so the most likely page moves.

Everything runs on one Apple-silicon Mac, for free. No API keys.

## How it works

```
sites.txt ─► capture.py ─► data/raw/*.json ─► build_dataset.py ─► data/train/*.jsonl ─► mlx_lm lora ─► adapters/
              (distill.js)                       (brief.py)                                              │
                                                                     evaluate.py ◄── build_site.py ◄─────┘
```

1. **Capture** (`capture.py`, `distill.js`). Loads each page in a real browser and scrolls it so everything renders. Production HTML is unusable as training text: minified bundles, hashed class names, megabytes of framework output. So `distill.js` reads the *computed* style of every visible element, keeps only what differs from an unstyled element, and writes it as Tailwind utilities. A page becomes a handful of clean, self-contained sections of a few hundred to a few thousand tokens each. Images, logos and large icons become sized stand-ins (`data-img`, `data-logo`, `data-icon`).
2. **Dataset** (`build_dataset.py`, `brief.py`). Each section becomes one example: a design brief (section type, what the company does, the page theme, what the section contains) and the section's HTML as the answer. Sites are split whole into train, validation and held-out, so every measurement is on sites the model has never seen.
3. **Train**. LoRA fine-tuning with [mlx-lm](https://github.com/ml-explore/mlx-lm). Settings are in `train.yaml`.
4. **Evaluate** (`evaluate.py`). For briefs from held-out sites, renders the real section, the untrained base model's answer and the trained model's answer side by side.
5. **Use** (`build_site.py`). Writes a whole landing page section by section against one shared theme taken from a real site.

## Run it

```bash
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python mlx-lm playwright pillow
```

Google Chrome must be installed; the scripts drive it headless.

```bash
.venv/bin/python capture.py sites.txt
```

```bash
.venv/bin/python build_dataset.py
```

```bash
.venv/bin/python -m mlx_lm lora -c train.yaml --model mlx-community/Qwen2.5-Coder-7B-Instruct-4bit --train --data data/train --iters 2000 --adapter-path adapters/v1
```

```bash
.venv/bin/python evaluate.py --adapter adapters/v1
```

```bash
.venv/bin/python build_site.py --name Tidewater --about "Payroll for restaurants." --headline "Payroll that runs itself" --features "Same-day tip payouts; Shift-aware scheduling; Tax filings handled" --style random --adapter adapters/v1
```

To check how faithfully a site is captured, `capture.py <url> --check` saves the original page and the page rebuilt from the distilled sections to `data/check/`, and `compare.py` puts them side by side.

## What to know before trusting it

- **Capture is lossy.** Fidelity ranges from near-exact to roughly-right depending on the site. Absolutely positioned decoration, background images, canvas and video are dropped; some multi-column layouts collapse. The model learns from the rebuilt version, flaws included.
- **Desktop only.** Pages are captured at 1440px wide, so the output has no responsive breakpoints yet. Capturing at two widths and merging them into `md:` variants is the next step.
- **No imagery.** The model lays out and styles; it does not produce product screenshots or illustration. Stand-ins render as tinted boxes.
- **The crawler is polite.** It obeys robots.txt (read per RFC 9309), loads at most three pages per site, and never retries a refusal.
- **Do not redistribute the captured data.** `data/` holds other companies' copy and design and is git-ignored. Share the code, the site list and the trained adapter, not the dataset. The model is meant to learn spacing, type and colour habits, not to reproduce a particular site; check outputs for copied text before publishing them.
- **The base model is Apache-2.0** (Qwen2.5-Coder-7B-Instruct). The 3B size of the same family is under a research licence; do not swap it in for a product.
