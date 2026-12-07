"""Side-by-side image of an original page and its rebuilt version, for eyeballing fidelity.

    python compare.py resend.com__home [--top 0] [--height 2400]
"""
import sys
from pathlib import Path
from PIL import Image

name = sys.argv[1]
args = dict(zip(sys.argv[2::2], sys.argv[3::2]))
top, height = int(args.get("--top", 0)), int(args.get("--height", 2400))
check = Path(__file__).parent / "data" / "check"
tiles = []
for kind in ("original", "rebuilt"):
    image = Image.open(check / f"{name}.{kind}.jpg").convert("RGB")
    tiles.append(image.crop((0, top, image.width, min(image.height, top + height))))
h = max(t.height for t in tiles)
sheet = Image.new("RGB", (tiles[0].width + tiles[1].width + 24, h), "#ff00aa")
sheet.paste(tiles[0], (0, 0))
sheet.paste(tiles[1], (tiles[0].width + 24, 0))
sheet.thumbnail((1800, 1800))
out = check / f"{name}.compare.{top}.jpg"
sheet.save(out, quality=82)
print(out)
