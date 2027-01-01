"""Turns the rendered lights into small pictures for the page.

python pack.py --in <folder of rooms.py> --out ../src/rooms      pictures and rooms.json for the page
python pack.py --in <folder of rooms.py> --look <folder>         finished pictures at a few hours, to judge a room

Every light is stored as the logarithm of 1 + STEEP * light / scale, so that the wall keeps fine steps beside a lamp that is
sixty times as bright.
The page turns this back into linear light, adds the lights up and only then applies the film curve.
"""
import argparse
import json
import pathlib

import bpy
import numpy as np
from PIL import Image

STEEP = 500.0
LAYERS = ["morning", "noon", "evening", "moon", "lamps"]
STILLS = {"day": 9, "evening": 18, "night": 21.5}  # for the time until the lights are loaded
SHOWN = "double-bed-wide"  # the About page shows each light of this room by itself


def load(place):
    image = bpy.data.images.load(str(place))
    w, h = image.size
    data = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(data)
    bpy.data.images.remove(image)
    return np.flipud(data.reshape(h, w, 4))[..., :3]


def ramp(x, points):
    hours, values = zip(*points)
    return float(np.interp(x, hours, values))


def weights(hour):
    """How much of each light there is. The same table stands in src/villa/room-light.js."""
    return [
        ramp(hour, [(5.5, 0), (7, 0.7), (9, 1), (11, 0.35), (12.5, 0)]),
        ramp(hour, [(7, 0), (9.5, 0.35), (12.5, 1), (15, 0.6), (17.5, 0)]),
        ramp(hour, [(14, 0), (17.5, 1), (18.6, 0.75), (19.8, 0)]),
        ramp(hour, [(5, 1), (6.5, 0), (18.6, 0), (20.5, 1)]),
        ramp(hour, [(5, 0.5), (6.5, 0), (17.6, 0), (19.2, 0.8), (21, 1), (24, 0.8)]),
    ]


def film(x):
    """AgX by Troy Sobotka, in the short form by Benjamin Wrensch, with a little more contrast."""
    into = np.array([[0.842479062253094, 0.0784335999999992, 0.0792237451477643],
                     [0.0423282422610123, 0.878468636469772, 0.0791661274605434],
                     [0.0423756549057051, 0.0784336, 0.879142973793104]])
    back = np.array([[1.19687900512017, -0.0980208811401368, -0.0990297440797205],
                     [-0.0528968517574562, 1.15190312990417, -0.0989611768448433],
                     [-0.0529716355144438, -0.0980434501171241, 1.15107367264116]])
    v = np.clip((np.log2(np.maximum(x @ into.T, 1e-10)) + 12.47393) / 16.5, 0, 1)
    v = 15.5 * v**6 - 40.14 * v**5 + 31.96 * v**4 - 6.868 * v**3 + 0.4298 * v**2 + 0.1191 * v - 0.00232
    luma = (v @ np.array([0.2126, 0.7152, 0.0722]))[..., None]
    v = np.maximum(luma + 1.25 * (np.maximum(v, 0) ** 1.18 - luma), 0)
    return np.clip(v @ back.T, 0, 1)


def soft(x, reach):
    """Three box blurs over height and width, nearly a Gauss blur."""
    for _ in range(3):
        for axis in (0, 1):
            edge = [(reach + 1, reach) if a == axis else (0, 0) for a in range(x.ndim)]
            total = np.cumsum(np.pad(x, edge, "edge"), axis=axis, dtype=np.float64)
            size, wide = x.shape[axis], 2 * reach + 1
            x = ((np.take(total, range(wide, size + wide), axis) - np.take(total, range(size), axis)) / wide).astype(np.float32)
    return x


def half(x):
    return (x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2]) / 4


def double(x):
    size = (x.shape[1] * 2, x.shape[0] * 2)
    return np.stack([np.asarray(Image.fromarray(x[..., i]).resize(size, Image.BICUBIC)) for i in range(x.shape[-1])], -1)


def calm(lamps, noon, far):
    """Far from a lamp the denoiser leaves bright specks on the walls. There the light is made smooth, without crossing an
    edge of a shadow or a thing, and the structure of the surface comes from the clean light of noon."""
    tiny = 1e-5
    dark, bright = np.log(lamps + tiny), np.log(noon + tiny)
    structure = bright - soft(bright, 4)

    def roughness(x):
        return np.sqrt(soft(x.mean(-1) ** 2, 9))

    specks = roughness(dark - soft(dark, 4)) - 1.15 * roughness(structure)
    share = soft(np.clip((specks - 0.015) / 0.05, 0, 1)[..., None], 6)
    light = dark - structure
    light = half(np.minimum(light, soft(light, 3) + 0.25))
    depth, surface = np.log(half(far)), half(soft(bright, 2)).mean(-1)
    reach = 14
    steps = [(dy, dx) for dy in range(-reach, reach + 1, 2) for dx in range(-reach, reach + 1, 2) if dy * dy + dx * dx <= reach * reach]
    for blur in (3, 1):
        guide = soft(light, blur).mean(-1)
        total, weight = np.zeros_like(light), np.zeros_like(guide)
        for step in steps:
            def there(x):
                return np.roll(x, step, (0, 1))

            unlike = ((guide - there(guide)) / 0.22) ** 2 + ((depth - there(depth)) / 0.02) ** 2 + ((surface - there(surface)) / 0.35) ** 2
            w = np.exp(-(step[0] ** 2 + step[1] ** 2) / 110 - unlike).astype(np.float32)
            total += there(light) * w[..., None]
            weight += w
        light = total / weight[..., None]
    clean = np.exp(double(light) + structure) - tiny
    return np.maximum(lamps * (1 - share) + clean * share, 0)


def finished(lights, hour):
    share = dict(zip(LAYERS, weights(hour)))
    total = sum(light * share[name] for name, light in lights.items())
    return Image.fromarray((film(total) * 255 + 0.5).astype(np.uint8))


def wall(picture):
    """The colour of the wall, which the page shows until the picture is there."""
    band = np.asarray(picture.convert("RGB"))[picture.height // 4 : picture.height * 9 // 20]
    return "#" + "".join(f"{round(x):02x}" for x in band.mean((0, 1)))

def main():
    parser = argparse.ArgumentParser(description="Packs the rendered lights for the page.")
    parser.add_argument("--in", dest="source", type=pathlib.Path, required=True)
    parser.add_argument("--out", type=pathlib.Path)
    parser.add_argument("--look", type=pathlib.Path)
    parser.add_argument("--hours", default="9,18,21.5")
    parser.add_argument("--quality", type=int, default=68)
    args = parser.parse_args()

    table = {}
    for folder in sorted(f for f in args.source.iterdir() if f.is_dir()):
        lights = {name: load(folder / f"{name}.exr") for name in LAYERS if (folder / f"{name}.exr").exists()}
        # Each light gets a similar brightness, so that the weights above mean the same in every room.
        level = {name: float(np.percentile(light.mean(-1), 60)) for name, light in lights.items()}
        goal = {"morning": 0.28, "noon": 0.38, "evening": 0.19, "moon": 0.022, "lamps": 0.10}
        lights = {name: light * goal[name] / max(level[name], 1e-6) for name, light in lights.items()}
        far = load(folder / "distance.exr")[..., 0]
        lights["lamps"] = calm(lights["lamps"], lights["noon"], far)
        if args.look:
            args.look.mkdir(parents=True, exist_ok=True)
            for hour in map(float, args.hours.split(",")):
                place = args.look / f"{folder.name}-{hour:g}.jpg"
                finished(lights, hour).save(place, quality=92)
                print(place)
        if args.out:
            args.out.mkdir(parents=True, exist_ok=True)
            scales = []
            for name in LAYERS:
                light = lights[name]
                scale = min(float(light.max()), goal[name] * 60)
                code = np.log1p(STEEP * np.clip(light / scale, 0, 1)) / np.log1p(STEEP)
                Image.fromarray((code * 255 + 0.5).astype(np.uint8)).save(args.out / f"{folder.name}-{name}.avif", quality=args.quality, subsampling="4:4:4", speed=5)
                scales.append(round(scale, 5))
                if folder.name == SHOWN:
                    alone = Image.fromarray((film(light) * 255 + 0.5).astype(np.uint8)).resize((480, 270), Image.LANCZOS)
                    alone.save(args.out / f"{folder.name}-only-{name}.avif", quality=args.quality, speed=5)
            walls = {}
            for name, hour in STILLS.items():
                still = finished(lights, hour)
                walls[name] = wall(still)
                still.save(args.out / f"{folder.name}-by-{name}.avif", quality=args.quality - 10, speed=5)
            near = 1 / np.maximum(far, 0.5)
            low, high = float(near.min()), float(near.max())
            picture = Image.fromarray(((near - low) / (high - low) * 255 + 0.5).astype(np.uint8))
            picture.resize((picture.width // 2, picture.height // 2), Image.BILINEAR).save(args.out / f"{folder.name}-near.avif", quality=80, speed=4)
            table[folder.name] = {"width": far.shape[1], "height": far.shape[0], "scales": scales, "near": [round(low, 4), round(high, 4)], "walls": walls}
    if args.out:
        (args.out / "rooms.json").write_text(json.dumps(table, indent=2) + "\n")


if __name__ == "__main__":
    main()
