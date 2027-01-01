# The rendered rooms

Three Python scripts build the four rooms, the breakfast table and the reception in Blender and turn them into the pictures in [src/rooms](../src/rooms). The site doesn't need them to run. You need them only to change a room.

| File | What it does |
| --- | --- |
| [rooms.py](rooms.py) | Builds every scene and renders it with Cycles, every light by itself |
| [parts.py](parts.py) | Walls, beds with simulated covers, lamps and materials |
| [assets.py](assets.py) | Fetches furniture and textures from [Poly Haven](https://polyhaven.com) (CC0) into `render/assets`, which Git ignores |
| [pack.py](pack.py) | Turns the lights into AVIF files and writes `rooms.json`. Of the room in `SHOWN` it also saves each light as a small finished picture for the About page |

## Run it

You need Python with `bpy` 5.3, `numpy` and `Pillow`, and a graphics card that Cycles can use through OptiX.

```bash
cd render
python rooms.py --out ../../lights --rooms single-bed --width 1120 --samples 64     # a quick look
python pack.py --in ../../lights --look ../../look
python rooms.py --out ../../lights --width 2240 --samples 256                       # all six scenes
python pack.py --in ../../lights --out ../src/rooms
```

`rooms.py` skips pictures that exist, so it can be stopped and started again. `--again` renders them again.

## Why each light is rendered separately

Light adds up. A room at 18:00 is the evening sun plus a part of the lamps. So each scene is rendered five times, with only the morning, the noon, the evening, the moon or the lamps switched on, and the page adds the five pictures with a weight for the hour. This gives every moment between two hours without another picture.

Adding is only right for linear light, and eight bits are too few for a dark wall next to a bright lamp. `pack.py` therefore stores the logarithm of the light, and [room-light.js](../src/villa/room-light.js) turns it back, adds, and applies the film curve last. The table of weights and the film curve are in both files. Change them together.

Far from a lamp, the denoiser leaves small bright specks on the walls. `calm` in `pack.py` finds them, because the lamp light is rougher there than the noon light on the same surface. It smooths the lamp light without crossing edges and takes the structure of the wall from noon.

`distance.exr` holds how far each point is from the camera. The page uses it to move near things more than far ones when the pointer moves.
