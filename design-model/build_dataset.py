"""Turn captured pages into training examples: a design brief in, a section out.

    python build_dataset.py [--model mlx-community/Qwen2.5-Coder-7B-Instruct-4bit] [--max-tokens 3000]

Reads data/raw/*.json and keeps only sections whose rebuild matched the
original (fidelity score, see fidelity.py). Writes data/train/{train,valid}.jsonl in the chat format
mlx-lm trains on, data/heldout.json (whole sites the model never sees, kept for
evaluation) and data/styles.json (real page themes to sample from at
generation time).

Sites are split whole: every section of a site goes to exactly one of train,
valid or held-out, so validation loss measures new sites, not new sections of
sites already seen.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import re
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlparse

from brief import SYSTEM, brief

HERE = Path(__file__).parent
RAW = HERE / "data" / "raw"
OUT = HERE / "data" / "train"


def site_name(meta: dict, host: str) -> str:
    if meta.get("site_name") and len(meta["site_name"]) <= 30:
        return meta["site_name"].strip()
    label = host.split(".")[0]
    # Prefer the spelling the site uses in its own title when the domain appears there.
    for part in re.split(r"\s*[|·•–—:\-]\s+", meta.get("title", "")):
        if part and part.lower().replace(" ", "") == label.lower():
            return part.strip()
    return label.capitalize()


def usable(section: dict, min_fidelity: float) -> bool:
    # Only teach from sections whose rebuild was checked against the original and matched.
    if section.get("fidelity") is None or section["fidelity"] < min_fidelity:
        return False
    outline = section["outline"]
    html = section["html"]
    if len(html) < 220:
        return False
    if section["kind"] not in ("logos", "nav") and outline["words"] < 4:
        return False
    # Mostly stand-ins and no words teaches nothing about design.
    stand_ins = outline["images"] + outline["logos"]
    if section["kind"] != "logos" and stand_ins > 12 and outline["words"] < 30:
        return False
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model", default="mlx-community/Qwen2.5-Coder-7B-Instruct-4bit", help="tokenizer used to measure length")
    parser.add_argument("--max-tokens", type=int, default=3000, help="longest section kept, in tokens")
    parser.add_argument("--min-fidelity", type=float, default=0.6, help="lowest rebuild score kept (see fidelity.py)")
    parser.add_argument("--heldout", type=int, default=12, help="sites kept entirely out of training, for evaluation")
    parser.add_argument("--valid", type=float, default=0.08, help="share of remaining sites used for validation")
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args()

    from mlx_lm import load

    _, tokenizer = load(args.model, lazy=True)

    by_site: dict[str, list[dict]] = defaultdict(list)
    themes: dict[str, dict] = {}
    seen: set[str] = set()
    dropped = Counter()
    for path in sorted(RAW.glob("*.json")):
        page = json.loads(path.read_text())
        host = urlparse(page["meta"]["url"]).netloc.removeprefix("www.")
        name = site_name(page["meta"], host)
        if path.name.endswith("__home.json"):
            themes[host] = {**page["theme"], "site": name}
        for section in page["sections"]:
            if section.get("fidelity") is None or section["fidelity"] < args.min_fidelity:
                dropped["unfaithful rebuild"] += 1
                continue
            if not usable(section, args.min_fidelity):
                dropped["thin"] += 1
                continue
            digest = hashlib.md5(re.sub(r"\s+", "", section["html"]).encode()).hexdigest()
            if digest in seen:  # the same nav and footer on every page of a site
                dropped["duplicate"] += 1
                continue
            seen.add(digest)
            tokens = len(tokenizer.encode(section["html"]))
            if tokens > args.max_tokens:
                dropped["too long"] += 1
                continue
            user = brief(section["kind"], name, page["meta"].get("description", ""), page["theme"], section["outline"])
            by_site[host].append({
                "fidelity": section["fidelity"],
                "kind": section["kind"],
                "tokens": tokens,
                "site": name,
                "host": host,
                "theme": page["theme"],
                "outline": section["outline"],
                "description": page["meta"].get("description", ""),
                "messages": [
                    {"role": "system", "content": SYSTEM},
                    {"role": "user", "content": user},
                    {"role": "assistant", "content": section["html"]},
                ],
            })

    hosts = sorted(by_site)
    random.Random(args.seed).shuffle(hosts)
    heldout = hosts[: args.heldout]
    rest = hosts[args.heldout :]
    n_valid = max(1, round(len(rest) * args.valid))
    valid_hosts, train_hosts = rest[:n_valid], rest[n_valid:]

    OUT.mkdir(parents=True, exist_ok=True)
    counts = {}
    for split, split_hosts in (("train", train_hosts), ("valid", valid_hosts)):
        rows = [row for host in split_hosts for row in by_site[host]]
        random.Random(args.seed).shuffle(rows)
        with (OUT / f"{split}.jsonl").open("w") as f:
            for row in rows:
                f.write(json.dumps({"messages": row["messages"]}, ensure_ascii=False) + "\n")
        counts[split] = rows
    (HERE / "data" / "heldout.json").write_text(json.dumps([row for host in heldout for row in by_site[host]], ensure_ascii=False))
    (HERE / "data" / "styles.json").write_text(json.dumps([themes[h] for h in train_hosts if h in themes], ensure_ascii=False, indent=1))

    train = counts["train"]
    print(f"sites: {len(train_hosts)} train, {len(valid_hosts)} valid, {len(heldout)} held out ({', '.join(heldout)})")
    print(f"sections: {len(train)} train, {len(counts['valid'])} valid; dropped {dict(dropped)}")
    print("by kind:", dict(Counter(r["kind"] for r in train).most_common()))
    lengths = sorted(r["tokens"] for r in train)
    if lengths:
        print(f"section tokens: median {lengths[len(lengths) // 2]}, 90th pct {lengths[int(len(lengths) * 0.9)]}, max {lengths[-1]}")


if __name__ == "__main__":
    main()
