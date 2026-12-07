"""How closely does a rebuilt section match the original it was distilled from?

The distiller is lossy and some sites defeat it. Training on a section whose
rebuild is broken teaches the model broken layout, so every section is scored
and only faithful ones are used.

The score compares *where things are*, not exact pixels: both screenshots are
reduced to a coarse grid of "something is drawn here" cells, and the score is
the share of drawn cells that have a drawn cell at or next to the same place in
the other image. Imagery is a stand-in box in the rebuild, so exact pixels
would never match; position and extent of content should.

    1.0  same layout
    0.7  recognisably the same section, some drift
    0.4  different layout (collapsed columns, lost background, wrong height)
"""

from __future__ import annotations

import io

import numpy as np
from PIL import Image

CELL = 30  # px; a line of body text is about one cell tall


def occupancy(image: Image.Image) -> np.ndarray:
    """Boolean grid: True where the cell holds something other than the background."""
    gray = np.asarray(image.convert("L"), dtype=np.int16)
    background = int(np.bincount(gray.ravel(), minlength=256).argmax())
    drawn = np.abs(gray - background) > 14
    rows, cols = drawn.shape[0] // CELL, drawn.shape[1] // CELL
    if rows == 0 or cols == 0:
        return np.zeros((1, max(cols, 1)), dtype=bool)
    cells = drawn[: rows * CELL, : cols * CELL].reshape(rows, CELL, cols, CELL).mean(axis=(1, 3))
    return cells > 0.03


def _grow(mask: np.ndarray) -> np.ndarray:
    """Each cell also counts for its eight neighbours: small shifts are not errors."""
    padded = np.pad(mask, 1)
    out = np.zeros_like(mask)
    for dy in (0, 1, 2):
        for dx in (0, 1, 2):
            out |= padded[dy : dy + mask.shape[0], dx : dx + mask.shape[1]]
    return out


def score(original: Image.Image, rebuilt: Image.Image) -> float:
    a, b = occupancy(original), occupancy(rebuilt)
    rows = max(a.shape[0], b.shape[0])
    cols = max(a.shape[1], b.shape[1])
    a = np.pad(a, ((0, rows - a.shape[0]), (0, cols - a.shape[1])))
    b = np.pad(b, ((0, rows - b.shape[0]), (0, cols - b.shape[1])))
    total = a.sum() + b.sum()
    if total == 0:
        return 0.0
    matched = (a & _grow(b)).sum() + (b & _grow(a)).sum()
    return round(float(matched / total), 3)


def open_bytes(data: bytes) -> Image.Image:
    return Image.open(io.BytesIO(data)).convert("RGB")


def pair_sheet(original: Image.Image, rebuilt: Image.Image) -> Image.Image:
    """Original on the left, rebuild on the right, for looking at what a score means."""
    height = min(1400, max(original.height, rebuilt.height))
    sheet = Image.new("RGB", (original.width + rebuilt.width + 20, height), "#ff2bd6")
    sheet.paste(original.crop((0, 0, original.width, min(original.height, height))), (0, 0))
    sheet.paste(rebuilt.crop((0, 0, rebuilt.width, min(rebuilt.height, height))), (original.width + 20, 0))
    sheet.thumbnail((1500, 1500))
    return sheet
