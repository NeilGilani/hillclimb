"""Load a model (base, or base plus the trained adapter) and write sections from briefs."""

from __future__ import annotations

import re

from mlx_lm import load, stream_generate
from mlx_lm.sample_utils import make_sampler

from brief import SYSTEM

BASE_MODEL = "mlx-community/Qwen2.5-Coder-7B-Instruct-4bit"


class Designer:
    def __init__(self, model: str = BASE_MODEL, adapter: str | None = None, temperature: float = 0.6, top_p: float = 0.9):
        self.model, self.tokenizer = load(model, adapter_path=adapter)
        self.sampler = make_sampler(temp=temperature, top_p=top_p)

    def section(self, user_brief: str, max_tokens: int = 3200) -> str:
        """One section of HTML for one brief."""
        prompt = self.tokenizer.apply_chat_template(
            [{"role": "system", "content": SYSTEM}, {"role": "user", "content": user_brief}],
            add_generation_prompt=True,
            tokenize=False,
        )
        pieces = []
        for chunk in stream_generate(self.model, self.tokenizer, prompt, max_tokens=max_tokens, sampler=self.sampler):
            pieces.append(chunk.text)
        return clean("".join(pieces))


def clean(text: str) -> str:
    """Keep the markup; drop code fences, chatter around it, and any document shell."""
    fenced = re.search(r"```(?:html)?\s*(.*?)(?:```|$)", text, re.S)
    if fenced:
        text = fenced.group(1)
    body = re.search(r"<body[^>]*>(.*?)(?:</body>|$)", text, re.S | re.I)
    if body:
        text = body.group(1)
    text = re.sub(r"<script\b.*?(?:</script>|$)", "", text, flags=re.S | re.I)
    start = text.find("<")
    end = text.rfind(">")
    return text[start : end + 1].strip() if start >= 0 and end > start else ""
