#!/usr/bin/env python3
"""Screen-space finish for the printed parts.

Three effects turn a flat-shaded mesh into something that reads as a
photograph of an FDM print:

  * layer lines - the part is printed in Z, so the surface is a stack of
    layers.  They show up as fine horizontal ripples on near-vertical faces
    and vanish on surfaces that face straight up.
  * grain - the matte plastic is not perfectly smooth; a little fine noise
    keeps the big flat panels from looking like painted plastic.
  * ambient occlusion - the crevices the print cannot reach are darker.

Everything here works off the world position, world normal and depth buffer
that `render_stl.rasterize` produces.

Usage:
  from print_finish import apply_finish
  apply_finish(colorbuf, worldbuf, normalbuf, zbuf, cam)
"""

import numpy as np
from PIL import Image, ImageFilter


LAYER_HEIGHT = 0.42  # mm per layer
LAYER_AMPLITUDE = 0.024  # how much a layer step catches the light
GRAIN_SCALE = 0.55  # mm per grain cell
GRAIN_AMPLITUDE = 0.026


def _hash3(points, seed=0):
    """A cheap deterministic hash of 3D points, in [0, 1).

    A splitmix-style mixer: the multiplies and the two shifts make every
    output bit depend on every input bit, so neighbouring cells of the
    grain do not turn into visible stripes.
    """
    p = np.floor(points * 1000.0).astype(np.int64)
    h = p[..., 0].astype(np.uint64) + np.uint64(seed * 0x9E3779B1)
    h = h * np.uint64(0x9E3779B97F4A7C15)
    h ^= p[..., 1].astype(np.uint64) * np.uint64(0xC2B2AE3D27D4EB4F)
    h ^= p[..., 2].astype(np.uint64) * np.uint64(0x165667B19E3779F9)
    h ^= h >> np.uint64(29)
    h = h * np.uint64(0xBF58476D1CE4E5B9)
    h ^= h >> np.uint64(32)
    return (h >> np.uint64(11)).astype(np.float64) / float(1 << 53)


def layer_lines(worldbuf, normalbuf, cam, zbuf, height=LAYER_HEIGHT, amplitude=LAYER_AMPLITUDE):
    """A brightness ripple that follows the print layers.

    The ripple is a function of world Z, so it lands exactly on the layers
    the printer would have laid down.  It fades out where the surface is
    edge-on to the layers (there the pattern would be finer than a pixel and
    would only alias) and where the surface faces straight up (there the
    layers are not visible at all).
    """
    valid = zbuf > 0
    z = worldbuf[..., 2]
    normal = normalbuf
    nz = np.abs(normal[..., 2])

    # How much world Z does one pixel of screen travel cover?  The world
    # step along the camera's up axis, projected onto the surface, is what
    # sets how finely the layers can show up.
    invz = np.where(valid, zbuf, 0.0)
    depth = np.where(valid, 1.0 / np.maximum(invz, 1e-6), 0.0)
    px_world = depth / cam.focal

    up = cam.basis[1]
    forward = cam.basis[2]
    facing_cam = np.abs(np.sum(normal * forward, axis=2))
    dz_per_px = px_world * np.abs(up[2] - np.sum(normal * up, axis=2) * nz)
    dz_per_px = dz_per_px / np.maximum(facing_cam, 0.2)

    cycles_per_px = dz_per_px / height
    # Fade once the pattern approaches the Nyquist limit.
    fade = np.clip(0.42 / np.maximum(cycles_per_px, 1e-6), 0.0, 1.0)
    fade = fade * fade * (3.0 - 2.0 * fade)

    # Vertical faces show the layers strongest; upward faces not at all.
    facing = 1.0 - np.clip(nz / 0.92, 0.0, 1.0)

    phase = z / height
    ripple = np.sin(2.0 * np.pi * phase)
    # Each layer is a rounded ridge with a valley under it, not a sine.
    ripple = np.sign(ripple) * np.abs(ripple) ** 0.65

    amount = amplitude * ripple * fade * facing
    return np.where(valid, 1.0 + amount, 1.0)


def grain(worldbuf, valid, scale=GRAIN_SCALE, amplitude=GRAIN_AMPLITUDE):
    """Fine matte-plastic noise, locked to the surface."""
    points = worldbuf / scale
    n = _hash3(points, seed=3) - 0.5
    n += (_hash3(points * 0.37, seed=11) - 0.5) * 0.7
    return np.where(valid, 1.0 + n * amplitude * 2.0, 1.0)


def _spiral(samples):
    """A golden-angle spiral of unit offsets."""
    idx = np.arange(samples, dtype=np.float64) + 0.5
    radius = np.sqrt(idx / samples)
    angle = idx * np.pi * (3.0 - np.sqrt(5.0))
    return np.stack([radius * np.cos(angle), radius * np.sin(angle)], axis=1)


def ambient_occlusion(cam, worldbuf, normalbuf, zbuf, radius=2.6, samples=14, strength=1.0):
    """Screen-space ambient occlusion.

    For every pixel we push a handful of points out into the hemisphere
    around the surface normal and ask whether the depth buffer has anything
    in front of them.  Half resolution is plenty: ambient occlusion is a
    low-frequency effect and it gets blurred afterwards anyway.
    """
    h, w = zbuf.shape
    hh, ww = h // 2, w // 2
    if hh < 2 or ww < 2:
        return np.ones((h, w), dtype=np.float64)

    # Downsample by picking the nearest sample of each 2x2 block.
    ys = np.clip(np.arange(hh) * 2, 0, h - 1)
    xs = np.clip(np.arange(ww) * 2, 0, w - 1)
    world = worldbuf[np.ix_(ys, xs)]
    normal = normalbuf[np.ix_(ys, xs)]
    depth = zbuf[np.ix_(ys, xs)]

    valid = depth > 0
    eye = np.asarray(cam.eye, dtype=np.float64)
    invz = np.where(valid, depth, 0.0)
    dist = np.where(valid, 1.0 / np.maximum(invz, 1e-6), 1.0)

    offsets = _spiral(samples)
    # A per-pixel random rotation so the sample pattern does not band.
    ang = _hash3(world * 0.5, seed=7) * (2.0 * np.pi)
    cos_a, sin_a = np.cos(ang), np.sin(ang)

    occlusion = np.zeros((hh, ww), dtype=np.float64)
    for ox, oy in offsets:
        rx = ox * cos_a - oy * sin_a
        ry = ox * sin_a + oy * cos_a

        # Offset in the camera's own plane, scaled to the world size of a
        # pixel at this depth, then lifted off the surface along the normal.
        right = cam.basis[0]
        up = cam.basis[1]
        px_world = dist / cam.focal
        tangent = (
            right[None, None, :] * (rx[..., None] * px_world[..., None])
            + up[None, None, :] * (ry[..., None] * px_world[..., None])
        )
        lift = normal * (radius * (0.35 + 0.65 * np.abs(rx)))[..., None]
        sample = world + tangent + lift

        rel = sample - eye
        view = rel @ cam.basis.T
        iz = 1.0 / np.maximum(view[..., 2], 1e-6)
        sx = cam.focal * view[..., 0] * iz + ww * 0.5
        sy = -cam.focal * view[..., 1] * iz + hh * 0.5

        ix = np.clip(np.rint(sx).astype(np.int64), 0, ww - 1)
        iy = np.clip(np.rint(sy).astype(np.int64), 0, hh - 1)
        inside = (sx >= 0) & (sx < ww) & (sy >= 0) & (sy < hh)

        scene_iz = depth[iy, ix]
        # The buffer holds 1/depth, so a larger value is nearer.
        blocked = inside & (scene_iz > iz * 1.002)
        occlusion += blocked

    ao = 1.0 - (occlusion / samples) * strength
    ao = np.clip(ao, 0.0, 1.0)
    ao = np.where(valid, ao, 1.0)

    # Blur and upsample.
    img = Image.fromarray((ao * 255).astype(np.uint8), "L")
    img = img.filter(ImageFilter.GaussianBlur(1.6))
    img = img.resize((w, h), Image.BILINEAR)
    return np.asarray(img, dtype=np.float64) / 255.0


def apply_finish(
    colorbuf,
    worldbuf,
    normalbuf,
    zbuf,
    cam,
    layer=True,
    grain_on=True,
    ao=True,
    ao_radius=2.6,
    ao_strength=1.0,
    ao_strength_slope=1.0,
):
    """Multiply the shaded colour by the print finish."""
    valid = zbuf > 0
    multiplier = np.ones((zbuf.shape[0], zbuf.shape[1], 1), dtype=np.float64)

    if layer:
        multiplier *= layer_lines(worldbuf, normalbuf, cam, zbuf)[..., None]
    if grain_on:
        multiplier *= grain(worldbuf, valid)[..., None]
    if ao:
        occlusion = ambient_occlusion(
            cam, worldbuf, normalbuf, zbuf, radius=ao_radius, strength=ao_strength
        )
        multiplier *= occlusion[..., None]

    out = colorbuf * multiplier
    return np.where(valid[..., None], out, colorbuf)
