#!/usr/bin/env python3
"""Render the seller's PSA slab stand.

The stand geometry is the seller's own STL.  It is printed in a single
blue, with fine silver trim lines laid into the face: one around the
outside of the cradle, one around the pocket the slab drops into, and one
around the front panel of the base.  The trim is real geometry, so it
catches the same studio light as the body and drops its own edge shadow
into it.

On top of that the render carries the finish of a real FDM print - layer
lines, matte grain, ambient occlusion in the crevices - and seats a PSA
slab in the recess the way a slab actually sits in a cradle.

The STL is not part of the site; keep it outside the public build.

Usage:
  python3 scripts/render_psa.py --stl /path/to/stand.stl --out public/stands/psa.webp
"""

import argparse
import os
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import print_finish  # noqa: E402
import render_stl as R  # noqa: E402
import slab_art  # noqa: E402
import trim  # noqa: E402

# ---------------------------------------------------------------- geometry
# Everything below is measured off the seller's mesh.

# The cradle's front plane.  It leans back 13.6 degrees from vertical.
# The origin sits at u = 0 (the panel's own x axis is the model's x axis).
PANEL_ORIGIN = np.array([0.0, -17.880, 13.746])
PANEL_U = np.array([1.0, 0.0, 0.0])
PANEL_V = np.array([0.0, 0.235250, 0.971955])
PANEL_N = np.array([0.0, -0.972080, 0.235280])

# The cradle frame's outer edge, in panel coordinates (u along the panel's
# width, v up the panel).
FRAME_OUTER = (-18.922, 87.078, 0.000, 157.560)

# The pocket the slab drops into: 82.5 x 136.47 mm, a PSA slab exactly.
POCKET = (-7.304, 75.201, 11.673, 148.137)

# The base's front panel: a plain rectangle, 139 x 13 mm.
BASE_PLANE_Y = -22.214
BASE_RECT = (-34.925, 104.078, 0.000, 13.000)
BASE_U = np.array([1.0, 0.0, 0.0])
BASE_V = np.array([0.0, 0.0, 1.0])
BASE_N = np.array([0.0, -1.0, 0.0])

# How wide the silver trim lines are.
TRIM_WIDTH = 2.4

# The slab sits this far behind the front plane of the pocket, and this far
# in from the pocket walls.
SLAB_DEPTH = 1.7
SLAB_CLEARANCE = 0.7

# The embossed badge on the front of the base.
PLAQUE_TL = (32.68, -24.73, 9.63)
PLAQUE_TR = (40.48, -24.73, 9.63)
PLAQUE_BR = (40.48, -24.73, 2.83)
PLAQUE_BL = (32.68, -24.73, 2.83)


# ---------------------------------------------------------------- helpers


def find_coeffs(dst_quad, src_quad):
    """Coefficients for a projective map from `dst_quad` onto `src_quad`."""
    matrix = []
    for (dx, dy), (sx, sy) in zip(dst_quad, src_quad):
        matrix.append([dx, dy, 1, 0, 0, 0, -sx * dx, -sx * dy])
        matrix.append([0, 0, 0, dx, dy, 1, -sy * dx, -sy * dy])
    A = np.array(matrix, dtype=np.float64)
    B = np.array(src_quad, dtype=np.float64).reshape(8)
    res = np.linalg.solve(A.T @ A, A.T @ B)
    return res


def quad_to_screen(cam, corners):
    pts = np.asarray(corners, dtype=np.float64)
    x, y, _ = cam.project(pts)
    return [(float(a), float(b)) for a, b in zip(x, y)]


def inset(corners, amount):
    """Pull a quad's corners toward its centre by `amount` millimetres."""
    pts = np.asarray(corners, dtype=np.float64)
    centre = pts.mean(axis=0)
    out = []
    for point in pts:
        delta = point - centre
        length = np.linalg.norm(delta)
        out.append(tuple(point - delta / length * amount))
    return out


def warp_to_quad(image, cam, corners, canvas_size):
    """Project `image` onto a quad in the scene, returning (rgb, mask)."""
    screen = quad_to_screen(cam, corners)
    width, height = image.size
    src = [(0, 0), (width, 0), (width, height), (0, height)]
    coeffs = find_coeffs(screen, src)
    warped = image.transform(
        canvas_size, Image.PERSPECTIVE, coeffs, resample=Image.BICUBIC
    )
    mask = Image.new("L", (width, height), 255).transform(
        canvas_size, Image.PERSPECTIVE, coeffs, resample=Image.BILINEAR
    )
    return warped, mask


def panel_point(u, v, depth=0.0):
    """A point in the cradle's front plane, `depth` mm behind it."""
    return trim.plane_point(PANEL_ORIGIN, PANEL_U, PANEL_V, u, v) - PANEL_N * depth


def shade_slab(texture, strength=0.99):
    """Light the slab the way it sits inside the pocket.

    The pocket only clips the outer millimetre of the slab, so the shadow
    has to stay gentle: anything heavier turns the white label to grey and
    flattens the card art.
    """
    width, height = texture.size
    yy = np.linspace(0.0, 1.0, height)[:, None]
    xx = np.linspace(0.0, 1.0, width)[None, :]

    # The top and right walls of the pocket shadow the slab.
    from_top = np.clip((0.09 - yy) / 0.09, 0, 1) ** 1.4
    from_right = np.clip((xx - 0.90) / 0.10, 0, 1) ** 1.4
    from_left = np.clip((0.06 - xx) / 0.06, 0, 1) ** 1.4
    light = strength * (1.0 - 0.16 * from_top) * (1.0 - 0.11 * from_right)
    light *= 1.0 - 0.07 * from_left

    # Soft occlusion in the corners of the pocket.
    edge = np.zeros_like(yy * 0 + xx * 0 + 1.0)
    for ramp in (
        np.clip(yy / 0.030, 0, 1),
        np.clip((1 - yy) / 0.030, 0, 1),
        np.clip(xx / 0.030, 0, 1),
        np.clip((1 - xx) / 0.030, 0, 1),
    ):
        edge = np.maximum(edge, ramp)
    light *= 1.0 - 0.30 * edge

    arr = np.asarray(texture, dtype=np.float64)
    arr[..., :3] *= light[..., None]
    # A breath of the blue room in the shadows of the clear acrylic.
    arr[..., 2] += (1.0 - light) * 9.0
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")


def build_plaque():
    """The silver PSA badge on the front of the base.

    The badge boss is part of the blue print; the logo itself is a silver
    foil decal on top of it.
    """
    w, h = 340, 300
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    silver = (222, 228, 236, 255)
    silver_dim = (168, 176, 190, 255)

    border = max(2, int(w * 0.035))
    draw.rectangle([0, 0, w - 1, h - 1], outline=silver_dim, width=border)

    font = ImageFont.truetype(slab_art.FONT_ANTON, 168)
    letters = ["P", "S", "A"]
    widths = [draw.textlength(ch, font=font) for ch in letters]
    x = (w - sum(widths)) / 2
    for ch, width in zip(letters, widths):
        draw.text((x, h / 2 + 4), ch, font=font, fill=silver, anchor="lm")
        x += width

    # A soft bevel so the foil catches the light like real metal.
    glow = img.filter(ImageFilter.GaussianBlur(3.0))
    out = Image.alpha_composite(glow, img)
    return out


# ---------------------------------------------------------------- the trim


def build_trim():
    """The silver trim lines, as geometry in the faces they sit on."""
    groups = []

    # Around the outside of the cradle frame.
    groups.append(
        trim.band_between_rects(
            PANEL_ORIGIN,
            PANEL_U,
            PANEL_V,
            FRAME_OUTER,
            trim.inset(*FRAME_OUTER, TRIM_WIDTH),
            PANEL_N,
        )
    )

    # Around the pocket the slab drops into.
    groups.append(
        trim.band_between_rects(
            PANEL_ORIGIN,
            PANEL_U,
            PANEL_V,
            trim.expand(*POCKET, TRIM_WIDTH),
            POCKET,
            PANEL_N,
        )
    )

    # Around the front panel of the base.
    groups.append(
        trim.band_between_rects(
            (0.0, BASE_PLANE_Y, 0.0),
            BASE_U,
            BASE_V,
            BASE_RECT,
            trim.inset(*BASE_RECT, TRIM_WIDTH),
            BASE_N,
        )
    )
    return trim.band_mesh(groups)


def slab_corners():
    """The slab's four corners, seated in the pocket."""
    u0, u1, v0, v1 = POCKET
    u0 += SLAB_CLEARANCE
    u1 -= SLAB_CLEARANCE
    v0 += SLAB_CLEARANCE
    v1 -= SLAB_CLEARANCE
    return [
        panel_point(u0, v1, SLAB_DEPTH),
        panel_point(u1, v1, SLAB_DEPTH),
        panel_point(u1, v0, SLAB_DEPTH),
        panel_point(u0, v0, SLAB_DEPTH),
    ]


# ---------------------------------------------------------------- the render


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stl", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--card", default="assets/art/collector-series.png")
    ap.add_argument("--width", type=int, default=850)
    ap.add_argument("--height", type=int, default=1013)
    ap.add_argument("--az", type=float, default=-108.0)
    ap.add_argument("--el", type=float, default=10.0)
    ap.add_argument("--fov", type=float, default=26.0)
    ap.add_argument("--fit", type=float, default=0.84)
    ap.add_argument("--ss", type=int, default=2)
    ap.add_argument("--seed", type=int, default=7)
    args = ap.parse_args()

    ss = args.ss
    W, H = args.width * ss, args.height * ss

    tris = R.load_stl(args.stl)
    verts, faces = R.weld(tris)
    normals = R.vertex_normals(tris).reshape(-1, 3)
    flat = tris.reshape(-1, 3)
    keys = np.round(flat / 1e-5).astype(np.int64)
    _, index, inverse = np.unique(keys, axis=0, return_index=True, return_inverse=True)
    acc = np.zeros((len(index), 3))
    np.add.at(acc, inverse, normals)
    acc /= np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-12)
    vnormals = acc

    lo, hi = verts.min(axis=0), verts.max(axis=0)
    centre = (lo + hi) / 2.0
    radius = float(np.linalg.norm(hi - lo)) / 2.0
    cam = R.fit_camera(
        verts, centre, args.az, args.el, radius * 2.9, args.fov, W, H, args.fit
    )

    # --- studio -----------------------------------------------------------
    key = np.array([0.55, -0.62, 0.56])
    fill = np.array([-0.75, -0.35, 0.30])
    rim = np.array([-0.25, 0.82, 0.42])
    lights = [
        {
            "dir": key,
            "color": (1.0, 0.95, 0.88),
            "intensity": 0.95,
            "spec_color": (1.0, 0.97, 0.92),
        },
        {
            "dir": fill,
            "color": (0.32, 0.38, 0.52),
            "intensity": 0.70,
            "spec_color": (0.5, 0.6, 0.9),
        },
        {
            "dir": rim,
            "color": (0.42, 0.50, 0.64),
            "intensity": 0.55,
            "spec_color": (0.7, 0.8, 1.0),
        },
    ]

    # Two softboxes: a big one over the front left, a smaller kicker on the
    # right.  These are what give the print its broad studio streak.
    softboxes = [
        {
            "centre": np.array([-95.0, -150.0, 210.0]),
            "normal": np.array([0.30, -0.72, 0.62]),
            "half_size": (150.0, 95.0),
            "color": (1.0, 0.97, 0.92),
            "softness": 0.55,
        },
        {
            "centre": np.array([190.0, -120.0, 120.0]),
            "normal": np.array([-0.72, -0.52, 0.45]),
            "half_size": (85.0, 130.0),
            "color": (0.80, 0.86, 1.0),
            "softness": 0.5,
        },
    ]

    material = {
        "base": [0.075, 0.165, 0.560],
        "spec": 0.13,
        "shininess": 26.0,
        "ambient": 1.0,
        "sky": [0.27, 0.31, 0.40],
        "ground": [0.06, 0.06, 0.09],
        "rim": [0.42, 0.50, 0.68],
        "rim_strength": 0.30,
        "softboxes": softboxes,
        "softbox_strength": 0.9,
    }

    face_colors = R.assign_colors(tris, "psa")
    worldbuf = np.zeros((H, W, 3), dtype=np.float64)
    normalbuf = np.zeros((H, W, 3), dtype=np.float64)
    zbuf, colorbuf = R.rasterize(
        cam,
        verts,
        faces,
        vnormals,
        W,
        H,
        material,
        lights,
        face_colors=face_colors,
        worldbuf=worldbuf,
        normalbuf=normalbuf,
    )

    # --- the print finish -------------------------------------------------
    colorbuf = print_finish.apply_finish(
        colorbuf, worldbuf, normalbuf, zbuf, cam, ao_strength=1.0
    )

    # --- the silver trim --------------------------------------------------
    # The trim is metal, so it is lit with its own cooler, harder rig: the
    # body's warm key would turn silver into brass.
    trim_tris = build_trim()
    tverts, tfaces = trim.to_scene(trim_tris)
    tnormals = R.vertex_normals(trim_tris).reshape(-1, 3)
    trim_lights = [
        {
            "dir": key,
            "color": (0.94, 0.96, 1.0),
            "intensity": 1.05,
            "spec_color": (1.0, 1.0, 1.0),
        },
        {
            "dir": fill,
            "color": (0.38, 0.45, 0.62),
            "intensity": 0.85,
            "spec_color": (0.62, 0.72, 1.0),
        },
        {
            "dir": rim,
            "color": (0.52, 0.62, 0.82),
            "intensity": 0.70,
            "spec_color": (0.80, 0.88, 1.0),
        },
    ]
    silver = {
        "base": [0.320, 0.340, 0.380],
        "spec": 0.50,
        "shininess": 55.0,
        "ambient": 1.0,
        "sky": [0.52, 0.57, 0.70],
        "ground": [0.16, 0.17, 0.21],
        "rim": [0.80, 0.88, 1.0],
        "rim_strength": 0.62,
        "softboxes": softboxes,
        "softbox_strength": 1.15,
    }
    R.rasterize(
        cam,
        tverts,
        tfaces,
        tnormals,
        W,
        H,
        silver,
        trim_lights,
        zbuf=zbuf,
        colorbuf=colorbuf,
    )

    alpha = (zbuf > 0).astype(np.float64)
    img = Image.fromarray((np.clip(colorbuf, 0, 1) * 255).astype(np.uint8), "RGB")

    # --- the slab, seated in the pocket -----------------------------------
    corners = slab_corners()
    texture = shade_slab(slab_art.build(args.card))
    slab, mask = warp_to_quad(texture, cam, corners, (W, H))
    mask = ImageChops.multiply(mask, slab.getchannel("A"))

    # The slab must sit behind the cradle, so it only shows where it is
    # genuinely nearer than the printed part.
    depth = np.zeros((H, W), dtype=np.float64)
    R.rasterize(
        cam,
        np.array(corners, dtype=np.float64),
        np.array([[0, 1, 2], [0, 2, 3]]),
        np.tile(np.array([0.0, -1.0, 0.0]), (4, 1)),
        W,
        H,
        {"base": [0, 0, 0], "spec": 0.0, "shininess": 1.0, "ambient": 0.0},
        [],
        zbuf=depth,
        colorbuf=np.zeros((H, W, 3), dtype=np.float64),
    )
    nearer = (depth > 0) & (depth > zbuf)
    mask_arr = np.asarray(mask, dtype=np.float64) * nearer
    img.paste(slab.convert("RGB"), (0, 0), Image.fromarray(mask_arr.astype(np.uint8), "L"))

    # --- the badge on the front of the base ---------------------------------
    plaque, pmask = warp_to_quad(
        build_plaque(), cam, [PLAQUE_TL, PLAQUE_TR, PLAQUE_BR, PLAQUE_BL], (W, H)
    )
    # The decal is mostly transparent; its own alpha has to go into the paste
    # mask or the empty parts of it land on the base as black.
    pmask = ImageChops.multiply(pmask, plaque.getchannel("A"))
    img.paste(plaque, (0, 0), pmask)

    out = Image.fromarray(
        np.dstack(
            [
                np.asarray(img, dtype=np.uint8),
                (alpha * 255).astype(np.uint8),
            ]
        ),
        "RGBA",
    )
    out = out.resize((args.width, args.height), Image.LANCZOS)
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    ext = os.path.splitext(args.out)[1].lower()
    fmt = {".png": "PNG", ".webp": "WEBP", ".jpg": "JPEG", ".jpeg": "JPEG"}.get(ext)
    out.save(args.out, format=fmt)
    print(f"wrote {args.out} {out.size} (tris={len(tris)}, faces={len(faces)})")


if __name__ == "__main__":
    main()
