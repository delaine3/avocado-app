from __future__ import annotations

import argparse
import json
from collections import deque
from pathlib import Path
from typing import Iterable

from PIL import Image

FAMILIES: list[tuple[str, list[tuple[str, str]]]] = [
    (
        "orangeSweets",
        [
            ("orange-slice", "Orange slice"),
            ("candied-peel", "Candied orange peel"),
            ("marmalade-jar", "Orange marmalade jar"),
            ("chocolate-orange", "Chocolate-dipped orange"),
            ("citrus-gift-box", "Citrus gift box"),
        ],
    ),
    (
        "appleSweets",
        [
            ("apple-slice", "Apple slice"),
            ("apple-butter-jar", "Apple butter jar"),
            ("caramel-apple", "Caramel apple"),
            ("toffee-cluster", "Toffee apple cluster"),
            ("orchard-candy-box", "Orchard candy box"),
        ],
    ),
    (
        "cherrySweets",
        [
            ("fresh-cherry", "Fresh cherry"),
            ("cherry-drop", "Cherry hard candy drop"),
            ("cherry-cordial", "Cherry cordial"),
            ("chocolate-cherries", "Chocolate-covered cherries"),
            ("cherry-truffle-box", "Cherry truffle box"),
        ],
    ),
    (
        "grapeSweets",
        [
            ("grape-bunch", "Grape bunch"),
            ("grape-chew", "Grape chew candy"),
            ("grape-jelly-square", "Grape jelly square"),
            ("sugared-jellies", "Sugared grape jellies"),
            ("vineyard-jar", "Vineyard candy jar"),
        ],
    ),
    (
        "peachSweets",
        [
            ("peach-slice", "Peach slice"),
            ("peach-ring", "Peach ring"),
            ("fruit-leather-roll", "Peach fruit leather roll"),
            ("peach-nougat", "Peach nougat"),
            ("peach-basket", "Peach sweet basket"),
        ],
    ),
]


def flood_remove_background(
    img: Image.Image,
    tolerance: int = 26,
    feather: int = 12,
) -> Image.Image:
    """Flood-fill near-white background from the borders so interior highlights survive."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_bg_candidate(r: int, g: int, b: int, a: int) -> bool:
        if a == 0:
            return True
        return min(r, g, b) >= 255 - tolerance and (max(r, g, b) - min(r, g, b)) <= tolerance

    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def try_seed(x: int, y: int) -> None:
        if visited[y][x]:
            return
        r, g, b, a = px[x, y]
        if is_bg_candidate(r, g, b, a):
            visited[y][x] = True
            q.append((x, y))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, a = px[nx, ny]
                if is_bg_candidate(r, g, b, a):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Soft edge cleanup along pixels touching removed background
    if feather > 0:
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                touches_bg = any(
                    0 <= nx < w and 0 <= ny < h and visited[ny][nx]
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
                )
                if touches_bg:
                    whiteness = (r + g + b) / 3.0
                    if whiteness > 255 - (tolerance + feather):
                        factor = max(0.0, min(1.0, (255.0 - whiteness) / float(feather + tolerance)))
                        px[x, y] = (r, g, b, int(round(a * factor)))

    return rgba


def trim_and_pad(img: Image.Image, pad: int = 12, canvas_size: int | None = None) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        size = canvas_size or 256
        return Image.new("RGBA", (size, size), (0, 0, 0, 0))

    cropped = img.crop(bbox)
    if canvas_size is None:
        out = Image.new("RGBA", (cropped.width + pad * 2, cropped.height + pad * 2), (0, 0, 0, 0))
        out.paste(cropped, (pad, pad), cropped)
        return out

    max_dim = max(1, canvas_size - pad * 2)
    scale = min(max_dim / cropped.width, max_dim / cropped.height, 1.0)
    new_w = max(1, int(round(cropped.width * scale)))
    new_h = max(1, int(round(cropped.height * scale)))
    resized = cropped.resize((new_w, new_h), Image.Resampling.LANCZOS)

    out = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    ox = (canvas_size - new_w) // 2
    oy = (canvas_size - new_h) // 2
    out.paste(resized, (ox, oy), resized)
    return out


def iter_cells(rows: int, cols: int) -> Iterable[tuple[int, int]]:
    for r in range(rows):
        for c in range(cols):
            yield r, c


def main() -> None:
    parser = argparse.ArgumentParser(description="Slice 5x5 Sunpatch confectionery sprite sheet.")
    parser.add_argument("input_image", type=Path, help="Path to the 5x5 sprite sheet (.webp or .png)")
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=Path("public/games/sunpatch-simple/sprites"),
        help="Output sprites root directory",
    )
    parser.add_argument("--tolerance", type=int, default=26, help="Background whiteness tolerance")
    parser.add_argument("--pad", type=int, default=14, help="Padding inside each output sprite")
    parser.add_argument(
        "--square-size",
        type=int,
        default=0,
        help="Optional uniform square output size (0 keeps trimmed+padded dimensions)",
    )
    args = parser.parse_args()

    sheet = Image.open(args.input_image)
    sheet_w, sheet_h = sheet.size
    rows, cols = 5, 5
    cell_w = sheet_w / cols
    cell_h = sheet_h / rows

    manifest: dict[str, list[dict[str, object]]] = {}

    for r, c in iter_cells(rows, cols):
        family_id, stages = FAMILIES[r]
        slug, label = stages[c]

        left = int(round(c * cell_w))
        top = int(round(r * cell_h))
        right = int(round((c + 1) * cell_w))
        bottom = int(round((r + 1) * cell_h))

        cell = sheet.crop((left, top, right, bottom))
        cleaned = flood_remove_background(cell, tolerance=args.tolerance)
        square = args.square_size if args.square_size > 0 else None
        final_sprite = trim_and_pad(cleaned, pad=args.pad, canvas_size=square)

        family_dir = args.out_dir / family_id
        family_dir.mkdir(parents=True, exist_ok=True)
        filename = f"stage-{c + 1:02d}-{slug}.png"
        out_path = family_dir / filename
        final_sprite.save(out_path, "PNG")

        manifest.setdefault(family_id, []).append(
            {
                "stage": c + 1,
                "slug": slug,
                "label": label,
                "file": f"{family_id}/{filename}",
            }
        )

    manifest_path = args.out_dir / "confectionery-orchard-manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Wrote 25 sprites to {args.out_dir} and manifest to {manifest_path}")


if __name__ == "__main__":
    main()