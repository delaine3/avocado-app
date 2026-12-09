"""Crop the owner's 1280×853 bakery sheet into the Sunpatch Bakery WebP set.

Run: python3 scripts/extract-sunpatch-bakery.py /path/to/2-Photo-2.jpg
Requires Pillow. Bounds are (left, top, right, bottom), excluding the last pixel.
"""
from collections import deque
from pathlib import Path
import argparse

from PIL import Image, ImageDraw

DESTINATION = Path(__file__).resolve().parents[1] / "public/games/sunpatch-simple/sprites/bakery"
CROPS = {
    "counter": (8, 77, 595, 235),
    "counter-front": (8, 202, 595, 234),
    "awning": (606, 78, 760, 125),
    "bubble": (928, 78, 1017, 148),
    "bubble-urgent": (1117, 266, 1188, 322),
    "rack": (332, 518, 689, 575),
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
    "bowl-empty": (326, 619, 417, 688),
    "bowl-filled": (421, 619, 511, 687),
    "bowl-mixing": (514, 587, 606, 688),
    "bowl-mixed": (608, 590, 699, 688),
    "oven-empty": (956, 344, 1113, 432),
    "oven-hot": (1118, 344, 1275, 432),
    "oven-burnt": (1119, 634, 1274, 730),
    "coin": (508, 742, 551, 785),
    "cloth": (838, 752, 921, 821),
    "lavender": (1033, 745, 1089, 821),
    "bell": (1143, 773, 1192, 818),
    "plaque": (22, 795, 109, 841),
}

# These silhouettes follow the ingredient art inside the printed tiles.
# Coordinates are on the source sheet. Remove the tile so the game can render it.
ILLUSTRATION_OUTLINES = {
    "bowl-empty": [(328,641),(333,634),(346,627),(368,624),(389,626),(407,632),(415,640),(413,657),(407,670),(397,680),(388,685),(349,685),(340,680),(331,667),(328,655)],
    "bowl-filled": [(423,640),(430,632),(443,626),(467,623),(489,626),(505,633),(510,640),(508,655),(503,668),(493,679),(484,685),(446,685),(435,679),(427,667),(423,652)],
    "cloth": [(839,818),(840,800),(869,760),(875,754),(917,754),(920,760),(915,774),(898,798),(894,816),(891,819)],
    "blueberry": [(19,544),(27,540),(31,536),(31,527),(39,526),(47,529),(53,535),(63,535),(69,541),(69,549),(73,558),(72,568),(65,571),(52,573),(42,571),(37,568),(23,551)],
    "flour": [(99,566),(103,552),(101,541),(108,534),(125,526),(139,526),(144,518),(152,519),(155,526),(144,541),(151,551),(154,569),(148,573),(108,574),(97,571)],
    "butter": [(178,553),(180,545),(193,542),(200,534),(211,528),(223,534),(230,540),(234,550),(233,558),(222,565),(208,571),(194,571),(178,565)],
    "sugar": [(258,543),(270,537),(280,530),(288,528),(308,540),(315,548),(313,559),(305,566),(295,571),(277,571),(265,565)],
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


def clean_component(image):
    """Discard isolated slivers from adjacent portraits, keeping the complete person."""
    alpha = image.getchannel("A")
    width, height = alpha.size
    pixels = {(x, y) for y in range(height) for x in range(width) if alpha.getpixel((x, y))}
    groups = []
    while pixels:
        seed = pixels.pop()
        queue = [seed]
        for x, y in queue:
            for neighbor in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if neighbor in pixels:
                    pixels.remove(neighbor)
                    queue.append(neighbor)
        groups.append(queue)
    if groups:
        mask = Image.new("L", image.size)
        ImageDraw.Draw(mask).point(max(groups, key=len), 255)
        image.putalpha(mask)
        image = image.crop(mask.getbbox())
    return image


def extract(sheet, name, bounds):
    crop = sheet.crop(bounds)
    if name in ILLUSTRATION_OUTLINES:
        crop = crop.convert("RGBA")
        alpha = Image.new("L", crop.size)
        left, top = bounds[:2]
        ImageDraw.Draw(alpha).polygon([(x-left, y-top) for x,y in ILLUSTRATION_OUTLINES[name]], fill=255)
        crop.putalpha(alpha)
        if not name.startswith("bowl-"):
            return crop.crop(alpha.getbbox())
    if name in ("counter", "counter-front"):
        return crop
    if name not in ILLUSTRATION_OUTLINES:
        crop = cut_white(crop, warm_paper=name.startswith("bowl-"))
    if name.startswith("customer-"):
        crop = clean_component(crop)
    if name.startswith("bowl-"):
        canvas = Image.new("RGBA", (94, 103))
        canvas.paste(crop, ((94-crop.width)//2, 103-crop.height))
        return canvas
    return crop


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
            crop = extract(sheet, name, bounds)
            crop.save(DESTINATION / f"{name}.webp", "WEBP", lossless=True, method=6)


if __name__ == "__main__":
    main()
