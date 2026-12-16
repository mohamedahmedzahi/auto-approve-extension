#!/usr/bin/env python3
"""Generate toolbar icons for the Auto Approve extension (optional).

The shipped manifest intentionally has no icon entries, so the repository
can be cloned and loaded with zero build steps. If you want proper icons:

    pip install Pillow
    python tools/make_icons.py

Then add this block to manifest.json:

    "icons": {
        "16": "icons/icon16.png",
        "32": "icons/icon32.png",
        "48": "icons/icon48.png",
        "128": "icons/icon128.png"
    }
"""
import os

from PIL import Image, ImageDraw

SIZES = [16, 32, 48, 128]
GREEN = (34, 197, 94, 255)
WHITE = (255, 255, 255, 255)


def make_icon(size: int) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    radius = max(2, round(size * 0.2))
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=GREEN)

    w = max(2, round(size / 8))
    pts = [
        (0.22 * size, 0.52 * size),
        (0.42 * size, 0.72 * size),
        (0.78 * size, 0.30 * size),
    ]
    d.line([(x, y) for x, y in pts], fill=WHITE, width=w, joint="curve")
    for x, y in (pts[0], pts[2]):  # round line caps
        r = w / 2
        d.ellipse([x - r, y - r, x + r, y + r], fill=WHITE)
    return img


def main() -> None:
    out_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "icons")
    os.makedirs(out_dir, exist_ok=True)
    for size in SIZES:
        path = os.path.join(out_dir, f"icon{size}.png")
        make_icon(size).save(path)
        print(f"wrote {path}")


if __name__ == "__main__":
    main()
