"""Cut the sheets of one picture set, art/<set>/, into web/img/<set>/*.webp.

    python3 -m algorhythm.crop ink

patterns.*  a 4 x 4 sheet on white paper, in the order of SHEET below
families.*  four pictures in a row, in the order of FAMILIES
axes.*      a 4 x 2 sheet, in the order of AXES
struct.*    three containers in a row, the first one is the picture of the axis: a tile is too small for all three
structs.*   a 3 x 3 sheet, in the order of STRUCTS: what a solution keeps its memory in, and the tools of the syntax
pens.*      one wide picture for the Detector page
"""
import sys
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
SHEET = [["hash", "prefix", "stack", "intervals"],
         ["linked", "two-pointers", "window", "binary-search"],
         ["bfs", "dfs", "topo", "backtracking"],
         ["matrix", "dp", "heap", "design"]]
FAMILIES = ["memory", "monotone", "traverse", "reuse"]

AXES = [["time", "data", "loops", "cond"],
        ["sub", "cache", "code", "learn"]]
STRUCTS = [["struct-few", "struct-dict", "struct-set"],
           ["struct-list", "struct-stack", "struct-queue"],
           ["struct-heap", "struct-calls", "syntax"]]


def ink(img):
    """Mask of everything that is not paper."""
    diff = ImageChops.difference(img, Image.new("RGB", img.size, "white")).convert("L")
    return diff.point(lambda v: 255 if v > 28 else 0)


def runs(mask, axis, count):
    """Split a mask into `count` blocks at its widest empty gaps along an axis."""
    line = mask.resize((mask.width, 1) if axis == "x" else (1, mask.height), Image.BOX)
    values = [v > 0 for v in line.get_flattened_data()]
    edges = [i for i, v in enumerate(values) if v]
    gaps = sorted(((b - a, a, b) for a, b in zip(edges, edges[1:]) if b - a > 1), reverse=True)
    cuts = sorted((a, b) for _, a, b in gaps[:count - 1])
    starts = [edges[0]] + [b for _, b in cuts]
    ends = [a for a, _ in cuts] + [edges[-1]]
    return list(zip(starts, ends))


def save(img, box, path, size):
    cell = img.crop(box)
    tight = ink(cell).getbbox()
    cell = cell.crop(tight)
    cell.thumbnail(size, Image.LANCZOS)
    pad = Image.new("RGB", (cell.width + 8, cell.height + 8), "white")
    pad.paste(cell, (4, 4))
    # push the near-white paper to pure white so the drawing sits on the page without a halo
    pad = pad.point(lambda v: 255 if v > 243 else v)
    pad.save(path, quality=82, method=6)
    print(path.stem, pad.size, path.stat().st_size // 1024, "KB")


def main(name):
    out = ROOT / "web" / "img" / name
    out.mkdir(parents=True, exist_ok=True)
    load = lambda stem: Image.open(next((ROOT / "art" / name).glob(f"{stem}.*"))).convert("RGB")
    for part, stems in (("patterns", SHEET), ("axes", AXES), ("structs", STRUCTS)):
        sheet = load(part)
        mask = ink(sheet)
        for names, (top, bottom) in zip(stems, runs(mask, "y", len(stems))):
            row = mask.crop((0, top, sheet.width, bottom + 1))
            for stem, (left, right) in zip(names, runs(row, "x", len(names))):
                save(sheet, (left, top, right + 1, bottom + 1), out / f"{stem}.webp", (380, 380))
    strip = load("families")
    for stem, (left, right) in zip(FAMILIES, runs(ink(strip), "x", 4)):
        save(strip, (left, 0, right + 1, strip.height), out / f"{stem}.webp", (460, 460))
    struct = load("struct")
    left, right = runs(ink(struct), "x", 3)[0]
    save(struct, (left, 0, right + 1, struct.height), out / "struct.webp", (380, 380))
    swap = load("swap")
    save(swap, (0, 0, *swap.size), out / "swap.webp", (380, 380))
    pens = load("pens")
    save(pens, (0, 0, *pens.size), out / "pens.webp", (1100, 700))


if __name__ == "__main__":
    main(sys.argv[1])
