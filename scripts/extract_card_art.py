#!/usr/bin/env python3
"""Recover the graded-card artwork from the site's PSA mockup.

The mockup was drawn in perspective, so the card inside the slab is a
keystone quad rather than a rectangle.  We recover its outline from the blue
frame, rectify it with a projective transform and store the result as a repo
asset.  The slab renderer then reuses that artwork so the stand render and
the rest of the catalogue show exactly the same card.

This is a one-shot migration: the committed output (assets/art/collector-
series.png) is the source of truth from here on.

Usage:
  python3 scripts/extract_card_art.py --source public/stands/psa.webp
"""

import argparse
import os

import numpy as np
from PIL import Image

# Outline of the card inside the mockup, recovered from the blue frame.
# Left and right edges are straight lines in the mockup's perspective view;
# these are the fitted line parameters (x = slope * y + intercept).
LEFT_SLOPE, LEFT_INTERCEPT = -0.04024, 244 + 0.04024 * 220
RIGHT_SLOPE, RIGHT_INTERCEPT = -0.02213, 654 + 0.02213 * 220
TOP_Y = 206.0
BOTTOM_Y = 731.0


def card_quad():
    """Return the card's four corners, clockwise from the top-left."""
    left = lambda y: LEFT_SLOPE * y + LEFT_INTERCEPT
    right = lambda y: RIGHT_SLOPE * y + RIGHT_INTERCEPT
    return [
        (left(TOP_Y), TOP_Y),
        (right(TOP_Y), TOP_Y),
        (right(BOTTOM_Y), BOTTOM_Y),
        (left(BOTTOM_Y), BOTTOM_Y),
    ]


def rectify(img, quad, out_size):
    """Warp a quad in `img` to the given rectangle size."""
    # PIL's QUAD filter wants (upper-left, lower-left, lower-right, upper-right)
    src = [c for point in (quad[0], quad[3], quad[2], quad[1]) for c in point]
    return img.transform(out_size, Image.QUAD, src, resample=Image.BICUBIC)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", default="public/stands/psa.webp")
    ap.add_argument("--out", default="assets/art/collector-series.png")
    ap.add_argument("--scale", type=int, default=2)
    args = ap.parse_args()

    im = Image.open(args.source).convert("RGB")
    quad = card_quad()
    width = int(round(quad[1][0] - quad[0][0]))
    height = int(round(quad[2][1] - quad[0][1]))
    print("card quad:", [(round(x, 1), round(y, 1)) for x, y in quad])
    print(f"rectifying to {width}x{height} then x{args.scale}")

    card = rectify(im, quad, (width * args.scale, height * args.scale))

    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    card.save(args.out)
    print("wrote", args.out, card.size)


if __name__ == "__main__":
    main()
