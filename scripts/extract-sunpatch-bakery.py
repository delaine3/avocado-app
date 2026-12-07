"""Crop the owner's 1280×853 bakery sheet into the Sunpatch Bakery WebP set.

Run: python3 scripts/extract-sunpatch-bakery.py /path/to/2-Photo-2.jpg
Requires Pillow. Bounds are (left, top, right, bottom), excluding the last pixel.
"""
from collections import deque
from pathlib import Path
import argparse

from PIL import Image

DESTINATION = Path(__file__).resolve().parents[1] / "public/games/sunpatch-simple/sprites/bakery"
CROPS = {
    "counter": (8, 77, 595, 235),
    "awning": (606, 78, 760, 125),
    "bubble": (928, 78, 1017, 148),
    "bubble-urgent": (1117, 266, 1188, 322),
    "rack": (332, 517, 689, 576),
    "pie": (12, 438, 85, 503),
    "shortcake": (174, 432, 244, 503),
    "carrot-cake": (251, 434, 320, 504),
    "pie-aging": (568, 440, 639, 505),
    "shortcake-aging": (419, 436, 489, 506),
    "carrot-cake-aging": (488, 437, 561, 506),
    "burnt-cake": (642, 436, 718, 505),
    "blueberry": (9, 515, 84, 585),
    "flour": (88, 514, 163, 586),
    "butter": (168, 515, 243, 585),
    "sugar": (247, 515, 323, 585),
    "bowl-empty": (326, 620, 418, 690),
    "bowl-filled": (420, 620, 513, 690),
    "bowl-mixing": (514, 587, 606, 689),
    "bowl-mixed": (608, 590, 699, 689),
    "oven-empty": (956, 344, 1113, 432),
    "oven-hot": (1118, 344, 1275, 432),
    "oven-burnt": (1119, 634, 1274, 730),
    "coin": (508, 742, 551, 785),
    "cloth": (838, 752, 913, 823),
    "lavender": (1033, 745, 1089, 821),
    "bell": (1143, 773, 1192, 818),
    "plaque": (22, 795, 109, 841),
}

# The two rows contain eight people, with three expressions per person.
PEOPLE = [
    (251, 335, [9, 94, 169, 251, 331, 406, 483, 563, 642, 719, 794, 869, 945]),
    (337, 425, [11, 91, 169, 252, 327, 401, 479, 559, 631, 713, 790, 864, 941]),
]


def cut_white(image, warm_paper=False):
    """Remove only the paper connected to the crop border, retaining white details."""
    rgba = image.convert("RGBA")
    px = rgba.load()
    width, height = rgba.size
    low, spread = (215, 48) if warm_paper else (212, 31)
    queue = deque([(x, y) for x in range(width) for y in (0, height - 1)])
    queue.extend((x, y) for y in range(height) for x in (0, width - 1))
    while queue:
        x, y = queue.popleft()
        if not (0 <= x < width and 0 <= y < height):
            continue
        r, g, b, alpha = px[x, y]
        if not alpha or min(r, g, b) < low or max(r, g, b) - min(r, g, b) > spread:
            continue
        px[x, y] = (0, 0, 0, 0)
        queue.extend(((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)))
    return rgba


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sheet", type=Path)
    with Image.open(parser.parse_args().sheet) as sheet:
        if sheet.size != (1280, 853):
            parser.error("Expected the original 1280 × 853 bakery sheet")
        for row, (top, bottom, edges) in enumerate(PEOPLE):
            for index, (left, right) in enumerate(zip(edges, edges[1:])):
                person, expression = divmod(index, 3)
                mood = ("waiting", "happy", "worried")[expression]
                CROPS[f"customer-{4*row+person}-{mood}"] = (left, top, right, bottom)
        DESTINATION.mkdir(parents=True, exist_ok=True)
        for name, bounds in CROPS.items():
            crop = sheet.crop(bounds)
            if name != "counter":
                crop = cut_white(crop, warm_paper=name.startswith("bowl-"))
            crop.save(DESTINATION / f"{name}.webp", "WEBP", quality=90, method=6)


if __name__ == "__main__":
    main()
