"""Builds the rooms of Hotel La Villa and renders them with Cycles, every light by itself. See README.md.

python rooms.py --out <folder> [--rooms single-bed,double-bed] [--shots wide,tall] [--layers morning,lamps] [--width 2240] [--samples 512]
"""
import argparse
import json
import math
import pathlib
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import parts as p

HEIGHT = 3.5
HIGH = 1.35  # how much higher ceiling and beams are in the upright pictures, so that the room fills them
DEPTH = 7.6
SHOTS = {
    "wide": {"size": (2240, 1260), "lens": 27, "eye": (0.0, -6.6, 1.5), "look": (0.0, 0.0, 1.42)},
    "tall": {"size": (1080, 2160), "lens": 50, "eye": (0.0, -6.9, 1.6), "look": (0.0, 0.0, 1.85)},
}
# Direction in which the light travels, its color and power, and the color and power of the sky in the windows.
DAYLIGHT = {
    "morning": {"sun": ((1, 1.25, -0.30), (1.0, 0.80, 0.56), 9.0), "sky": ((0.66, 0.82, 1.0), 120)},
    "noon": {"sun": ((1, 0.42, -1.15), (1.0, 0.95, 0.86), 11.0), "sky": ((0.74, 0.87, 1.0), 260)},
    "evening": {"sun": ((1, 0.80, -0.21), (1.0, 0.40, 0.12), 8.0), "sky": ((1.0, 0.60, 0.48), 60)},
    "moon": {"sun": ((1, 1.05, -0.42), (0.24, 0.42, 1.0), 1.2), "sky": ((0.18, 0.34, 1.0), 10)},
}
LAYERS = [*DAYLIGHT, "lamps"]


def tone(text):
    """'#d9a24f' as linear color."""
    c = np.array([int(text[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return tuple(np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).tolist())


# ---------- the shell of every room ----------

def shell(width, color, windows=((-5.3, -3.9), (-3.2, -1.8)), sill=0.35, top=2.95):
    """Floor, ceiling, back wall and the left wall with the windows through which all daylight comes."""
    plaster = p.textured("plaster", "white_plaster_02", 2.6, tone(color), bump=0.006, gloss=0.85, grey=True, gain=1.35)
    white = p.textured("ceiling", "white_plaster_02", 3.0, tone("#fbeed6"), bump=0.004, gloss=0.9, grey=True, gain=1.5)
    tiles = p.textured("floor", "terracotta_floor_tiles", 1.9, tone("#f2cdb4"), bump=0.006)
    beam = p.textured("beam", "dark_wooden_planks", 1.6, tone("#c9a684"), bump=0.006)
    thick, left = 0.38, -width / 2
    p.wall("back wall", width + 0.8, HEIGHT + HIGH, 0.2, [], plaster, Matrix.Translation((left - 0.4, 0.1, 0)) @ p.UPRIGHT)  # the walls reach above the ceiling, see HIGH
    side = Matrix.Rotation(math.pi / 2, 4, "Z") @ p.UPRIGHT
    p.wall("left wall", DEPTH + 1.2, HEIGHT + HIGH, thick, [(DEPTH + a, DEPTH + b, sill, top) for a, b in windows], plaster,
           Matrix.Translation((left - thick / 2, -DEPTH, 0)) @ side)
    p.wall("right wall", DEPTH + 1.2, HEIGHT + HIGH, 0.2, [], plaster, Matrix.Translation((width / 2 + 0.1, -DEPTH, 0)) @ side)
    p.wall("wall behind the camera", width + 0.8, HEIGHT + HIGH, 0.2, [], plaster, Matrix.Translation((left - 0.4, -DEPTH - 0.1, 0)) @ p.UPRIGHT)
    p.box("floor", (width + 1, DEPTH + 1, 0.1), (0, -DEPTH / 2, -0.05), tiles, 0)
    p.box("ceiling", (width + 1, DEPTH + 1, 0.1), (0, -DEPTH / 2, HEIGHT + 0.05), white, 0)
    for y in np.arange(-0.75, -DEPTH, -1.15):
        p.box("beam", (width + 0.1, 0.17, 0.2), (0, y, HEIGHT - 0.1), beam, 0.012)
    # The beams lie on a timber along each side wall. Without it they seem to end in the air.
    for side in (-1, 1):
        p.box("wall plate", (0.16, DEPTH, 0.17), (side * (width / 2 - 0.07), -DEPTH / 2, HEIGHT - 0.28), beam, 0.012)
    p.box("skirting", (width, 0.02, 0.11), (0, -0.01, 0.055), white, 0.004)

    for layer, light in DAYLIGHT.items():
        direction, sun_color, sun_power = light["sun"]
        data = bpy.data.lights.new(f"{layer} sun", "SUN")
        data.energy, data.color, data.angle = sun_power, sun_color, math.radians(0.9)
        sun = p.link(data.name, data)
        sun.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()
        sun["layer"] = layer
        sky_color, sky_power = light["sky"]
        for a, b in windows:
            data = bpy.data.lights.new(f"{layer} sky", "AREA")
            data.shape, data.size, data.size_y = "RECTANGLE", b - a, top - sill
            data.energy, data.color = sky_power, sky_color
            sky = p.link(data.name, data, place=(left - thick - 0.05, (a + b) / 2, (sill + top) / 2))
            sky.rotation_euler = Vector((1, 0, -0.12)).to_track_quat("-Z", "Y").to_euler()
            sky.visible_camera = False
            sky["layer"] = layer


def looks(cover, throw, cushion, wood="walnut_veneer"):
    return {
        "wood": p.textured("wood", wood, 1.3, tone("#e9cfae"), bump=0.001),
        "linen": p.textured("linen", "rough_linen", 0.35, tone("#f7f2e8"), bump=0.0008, gloss=0.9, sheen=0.3, grey=True),
        "cover": p.textured("cover", "waffle_pique_cotton", 0.30, tone(cover), bump=0.0015, gloss=0.9, sheen=0.1, grey=True),
        "throw": p.textured("throw", "wool_boucle", 0.40, tone(throw), bump=0.004, gloss=0.95, sheen=0.05, grey=True, gain=1.3),
        "cushion": p.textured("cushion", "quatrefoil_jacquard_fabric", 0.28, tone(cushion), bump=0.001, gloss=0.8, sheen=0.1, grey=True, gain=1.2),
        "shade": p.see_through("shade", tone("#f3e3c4"), 0.6),
        "clay": p.plain("glaze", tone("#8a4a2c"), 0.25, Coat_Weight=0.6),
        "brass": p.plain("brass", tone("#c79a4b"), 0.28, 1.0),
    }


def rug(x, y, width, length, color, second="#8a3b22"):
    """Woven in stripes across, with fringes at both ends."""
    wool = [p.textured("rug", "poly_wool_herringbone", 0.55, tone(c), bump=0.006, gloss=1.0, sheen=0.05, grey=True, gain=1.3) for c in (color, second)]
    edge = 0.0
    for share, kind in ((0.05, 0), (0.04, 1), (0.02, 0), (0.02, 1), (0.74, 0), (0.02, 1), (0.02, 0), (0.04, 1), (0.05, 0)):
        p.box("rug", (width * share, length, 0.014), (x + width * (edge + share / 2 - 0.5), y, 0.007), wool[kind], 0)
        edge += share
    random = np.random.default_rng(2)
    for side in (-1, 1):
        for along in np.arange(-length / 2 + 0.02, length / 2, 0.028):
            p.box("fringe", (0.09, 0.011, 0.007), (x + side * (width / 2 + 0.04), y + along, 0.005), wool[0], 0, random.uniform(-0.25, 0.25))


# ---------- the rooms ----------

def single_bed():
    shell(8.2, "#eeb04a")
    l = looks("#ead9b8", "#1d4a8c", "#c4562a")
    p.bed(2.25, 1.0, l, pillows=1, seed=4)
    rug(2.0, -2.5, 2.7, 1.9, "#ecd9b4", "#1f3c6b")
    p.furniture("painted_wooden_nightstand", (1.25, -0.32, 0), height=0.56)
    p.table_lamp((1.25, -0.32, 0.56), l["clay"], l["shade"], 42)
    p.furniture("WoodenTable_01", (-2.35, -0.48, 0), height=0.76)
    p.furniture("painted_wooden_chair_02", (-2.1, -1.25, 0), turn=196)
    p.furniture("desk_lamp_arm_01", (-3.0, -0.42, 0.76), turn=-30)
    p.bulb((-2.82, -0.55, 1.12), 9, 0.05)
    p.furniture("book_encyclopedia_set_01", (-1.75, -0.36, 0.76), turn=8)
    p.furniture("potted_plant_02", (-3.55, -1.55, 0), height=1.25, turn=40)
    p.furniture("vintage_suitcase", (0.1, -0.35, 0), turn=-6, height=0.42)


def double_bed():
    shell(8.2, "#2e6ea8")
    l = looks("#efe0c4", "#dc8f1e", "#123a72")
    p.bed(1.75, 1.8, l, seed=6)
    rug(1.75, -2.35, 3.3, 2.0, "#f2e4c8", "#c9822c")
    for x in (0.52, 2.98):
        p.furniture("ClassicNightstand_01", (x, -0.33, 0), height=0.58)
        p.table_lamp((x, -0.33, 0.58), l["brass"], l["shade"], 40)
    p.furniture("modern_arm_chair_01", (-2.35, -1.5, 0), turn=-38)
    p.furniture("side_table_01", (-1.35, -1.05, 0), height=0.52)
    p.furniture("ceramic_vase_02", (-1.35, -1.05, 0.52), height=0.27)
    p.furniture("potted_plant_01", (-3.5, -0.85, 0), height=1.55, turn=15)


def twin_bed():
    shell(8.2, "#77824f")
    l = looks("#ecdfc3", "#b8441c", "#e5ab3a", wood="oak_veneer_01")
    for x, seed in ((0.6, 8), (2.55, 11)):
        p.bed(x, 1.0, l, pillows=1, seed=seed)
    rug(1.6, -2.6, 3.9, 1.5, "#f0deb8", "#a94b2a")
    p.furniture("painted_wooden_nightstand", (1.575, -0.32, 0), height=0.56)
    p.table_lamp((1.575, -0.32, 0.56), l["clay"], l["shade"], 46)
    p.furniture("painted_wooden_cabinet", (-3.1, -0.36, 0), height=1.3)
    p.furniture("ceramic_vase_02", (-3.35, -0.36, 1.3))
    p.furniture("mid_century_lounge_chair", (-1.55, -1.45, 0), turn=-25)
    p.furniture("potted_plant_04", (-0.45, -0.35, 0), height=0.7)


def four_bed_suite():
    shell(9.6, "#b2552f", windows=((-6.9, -5.4), (-4.9, -3.4), (-2.9, -1.4)))
    l = looks("#eddfc5", "#34603a", "#eab040")
    for x, seed in ((-0.75, 14), (0.7, 15), (2.15, 16), (3.6, 17)):
        p.bed(x, 0.98, l, pillows=1, seed=seed, headboard=1.15)
    for x in (-0.025, 1.425, 2.875):
        p.furniture("painted_wooden_nightstand", (x, -0.3, 0), height=0.5)
    for x in (-0.025, 2.875):
        p.table_lamp((x, -0.3, 0.5), l["clay"], l["shade"], 40)
    rug(-3.1, -2.3, 2.5, 2.9, "#f3e2bd", "#3f5a3a")
    p.furniture("sofa_03", (-3.15, -0.75, 0))
    p.furniture("coffee_table_round_01", (-3.1, -2.2, 0), height=0.36)
    p.furniture("wooden_bowl_01", (-3.1, -2.2, 0.36), height=0.1)
    p.furniture("potted_plant_01", (-4.35, -2.0, 0), height=1.6)


def breakfast():
    """The laid table. The camera sits low at its end, so the food is near and the windows are at the left."""
    shell(8.2, "#e0a07e")
    l = looks("#f6efe2", "#b65a33", "#1f3c6b", wood="oak_veneer_01")
    china = p.plain("china", tone("#f6f1e6"), 0.12, Coat_Weight=0.5)
    glaze = p.plain("blue glaze", tone("#1f4f86"), 0.15, Coat_Weight=0.6)
    juice = p.plain("juice", tone("#f28a12"), 0.08, Coat_Weight=1.0)
    glass = p.plain("glass", tone("#dfe9e6"), 0.05, Coat_Weight=1.0)
    top, x0, y0 = 0.76, 0.35, -2.9
    p.box("table top", (1.15, 3.1, 0.045), (x0, y0, top - 0.0225), l["wood"], 0.008)
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.box("table leg", (0.08, 0.08, top - 0.045), (x0 + sx * 0.48, y0 + sy * 1.42, (top - 0.045) / 2), l["wood"], 0.008)
    runner = p.sheet("runner", 0.42, 3.55, (x0, y0, top + 0.03), ripple=0.006, seed=3)
    table = p.box("stop", (1.15, 3.1, 0.3), (x0, y0, top - 0.15), None, 0.01)
    p.solid(table, True, 0.003)
    p.drop(runner, 45, 0.004, folding=0.4)
    bpy.data.objects.remove(table)
    runner.data.materials.append(l["throw"])
    p.puffed(runner, 0.004)

    def plate(x, y, r, material, z=top):
        p.lathe("plate", [(0, 0.006), (r * 0.62, 0.006), (r * 0.72, 0.010), (r, 0.022), (r, 0.026), (r * 0.70, 0.015), (r * 0.60, 0.012), (0, 0.012)], material, (x, y, z))

    def cup(x, y):
        plate(x, y, 0.078, china)
        p.lathe("cup", [(0, 0), (0.024, 0), (0.026, 0.006), (0.036, 0.03), (0.042, 0.062), (0.039, 0.062), (0.033, 0.03), (0.022, 0.009), (0, 0.009)], china, (x, y, top + 0.013))
        p.lathe("coffee", [(0, 0.05), (0.0385, 0.05)], p.plain("coffee", tone("#2a140a"), 0.05), (x, y, top + 0.013))

    def tumbler(x, y):
        # Real glass needs caustics to let light through, so the glass is its thick foot, its rim and the juice.
        p.lathe("glass", [(0, 0), (0.030, 0), (0.031, 0.012), (0, 0.012)], glass, (x, y, top))
        p.lathe("juice", [(0, 0.012), (0.031, 0.012), (0.0345, 0.088), (0, 0.088)], juice, (x, y, top))
        p.lathe("rim", [(0.0345, 0.088), (0.0355, 0.108), (0.0340, 0.108), (0.0335, 0.088)], glass, (x, y, top))

    for side, turn in ((-1, 90), (1, -90)):
        for y in (-3.85, -3.0, -2.15):
            x = x0 + side * 0.40
            plate(x, y, 0.135, glaze)
            plate(x, y, 0.10, china, top + 0.012)
            cup(x - side * 0.03, y + 0.24)
            tumbler(x - side * 0.10, y - 0.21)
            p.furniture("painted_wooden_chair_01", (x0 + side * 0.86, y, 0), turn=turn)
            if (side, y) != (1, -2.15):
                p.furniture("croissant", (x, y, top + 0.028), turn=turn + 35, size="1k")
    p.furniture("wicker_basket_01", (x0, -3.5, top + 0.006), turn=12)
    for k, (dx, dy, dz, turn) in enumerate([(-0.07, 0.04, 0.03, 20), (0.06, -0.03, 0.03, 70), (0.0, 0.05, 0.075, -30), (0.03, -0.05, 0.08, 110)]):
        p.furniture("croissant", (x0 + dx, -3.5 + dy, top + dz), turn=turn, size="1k")
    p.furniture("wooden_bowl_01", (x0, -2.85, top + 0.006))
    for dx, dy, dz, turn in [(-0.06, 0.02, 0.03, 0), (0.05, 0.05, 0.03, 80), (0.03, -0.06, 0.03, 200), (0.0, 0.0, 0.085, 130)]:
        p.furniture("food_apple_01", (x0 + dx, -2.85 + dy, top + dz), turn=turn, size="1k")
    p.furniture("jug_01", (x0 + 0.02, -2.35, top + 0.006), turn=70)
    p.furniture("brass_vase_03", (x0, -4.05, top + 0.006))
    p.furniture("painted_wooden_cabinet", (2.9, -0.36, 0), height=1.25)
    p.furniture("ceramic_vase_02", (2.55, -0.36, 1.25))
    p.furniture("brass_pot_01", (3.2, -0.36, 1.25), height=0.24)
    p.furniture("potted_plant_01", (-3.4, -0.85, 0), height=1.7)
    p.furniture("potted_plant_02", (-1.9, -0.6, 0), height=0.95, turn=60)
    for y in (-3.6, -2.2):
        hanging_lamp((x0, y, 1.72), l["brass"], 46)


def hanging_lamp(place, metal, power):
    """A brass bell on a rope, open at the bottom."""
    x, y, z = place
    p.lathe("rope", [(0.006, 0), (0.006, HEIGHT - z - 0.2)], metal, (x, y, z + 0.2), 8)
    p.lathe("bell", [(0.17 * math.cos(a) ** 0.8, 0.21 * math.sin(a)) for a in np.linspace(0, np.pi / 2 - 0.001, 24)], metal, place)
    p.bulb((x, y, z + 0.05), power, 0.035)


def reception():
    """The desk, a wall of a hundred keys behind it, and a bench for the guests. The gate of the villa opens here."""
    shell(8.2, "#dba14c")
    l = looks("#f6efe2", "#1f3c6b", "#a94b2a")
    x0 = 1.0
    wood, stone = l["wood"], p.plain("stone", tone("#efe6d4"), 0.35)
    p.box("desk", (3.0, 0.62, 1.02), (x0, -1.75, 0.51), wood, 0.01)
    for k in range(6):
        p.box("panel", (0.42, 0.02, 0.78), (x0 - 1.225 + k * 0.49, -2.065, 0.5), wood, 0.008)
    p.box("desk top", (3.16, 0.78, 0.045), (x0, -1.78, 1.043), stone, 0.01)
    # Ten rows of ten hooks: one key for every room of the hotel.
    p.box("key board", (2.3, 0.035, 1.62), (x0, -0.018, 1.95), wood, 0.008)
    tag = p.plain("tag", tone("#a94b2a"), 0.5)
    random = np.random.default_rng(5)
    for row in range(10):
        for column in range(10):
            x, z = x0 - 0.99 + column * 0.22, 2.66 - row * 0.155
            p.box("hook", (0.012, 0.03, 0.012), (x, -0.05, z), l["brass"], 0.002)
            if random.random() < 0.62:
                p.box("key", (0.010, 0.006, 0.05), (x, -0.058, z - 0.03), l["brass"], 0.002)
                p.box("tag", (0.032, 0.008, 0.05), (x + random.uniform(-0.004, 0.004), -0.058, z - 0.075), tag, 0.006, random.uniform(-0.2, 0.2))
    for x in (x0 - 1.25, x0 + 1.25):
        p.table_lamp((x, -1.72, 1.065), l["clay"], l["shade"], 40)
    p.lathe("bell", [(0.045, 0), (0.045, 0.008), (0.038, 0.012), (0.034, 0.03), (0.018, 0.045), (0.006, 0.048), (0.006, 0.058), (0, 0.06)], l["brass"], (x0 + 0.45, -1.95, 1.065))
    p.box("guest book", (0.46, 0.32, 0.03), (x0 - 0.15, -1.9, 1.08), p.plain("paper", tone("#f7f0df"), 0.8), 0.006, 0.05)
    p.furniture("brass_vase_01", (x0 + 0.85, -1.7, 1.065), height=0.42)
    p.furniture("painted_wooden_bench", (-2.5, -0.5, 0))
    p.furniture("vintage_suitcase", (-1.35, -1.15, 0), turn=-16, height=0.46)
    p.furniture("potted_plant_01", (-3.6, -0.8, 0), height=1.9, turn=30)
    p.furniture("potted_plant_02", (3.5, -0.9, 0), height=1.15)
    rug(-0.2, -3.6, 4.2, 1.7, "#efd9ad", "#a94b2a")
    hanging_lamp((-2.3, -2.4, 2.25), l["brass"], 55)


ROOMS = {"single-bed": single_bed, "double-bed": double_bed, "twin-bed": twin_bed, "four-bed-suite": four_bed_suite,
         "breakfast": breakfast, "reception": reception}
EYES = {
    "four-bed-suite": {"wide": {"lens": 20}, "tall": {"eye": (1.35, -6.9, 1.6), "look": (1.45, 0, 1.85), "lens": 40}},
    "single-bed": {"tall": {"eye": (1.2, -6.9, 1.6), "look": (1.3, 0, 1.85)}},
    "double-bed": {"tall": {"eye": (1.45, -6.9, 1.6), "look": (1.6, 0, 1.85)}},
    "twin-bed": {"tall": {"eye": (1.45, -6.9, 1.6), "look": (1.55, 0, 1.85)}},
    "breakfast": {"wide": {"eye": (-0.35, -6.1, 1.42), "look": (0.1, -1.2, 1.0), "lens": 28},
                  "tall": {"eye": (0.2, -6.8, 1.7), "look": (0.35, 0, 1.55), "lens": 44}},
    "reception": {"tall": {"eye": (0.6, -6.9, 1.6), "look": (0.8, 0, 1.85), "lens": 44}},
}

# ---------- rendering ----------

def set_up(samples):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    devices = bpy.context.preferences.addons["cycles"].preferences
    devices.compute_device_type = "OPTIX"
    devices.refresh_devices()
    for device in devices.devices:
        device.use = device.type == "OPTIX"
    c = scene.cycles
    c.device, c.samples, c.adaptive_threshold = "GPU", samples, 0.008
    c.use_denoising, c.denoiser, c.denoising_prefilter = True, "OPENIMAGEDENOISE", "ACCURATE"
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces = 9, 6, 3, 6
    c.sample_clamp_indirect, c.caustics_reflective, c.caustics_refractive = 6, False, False
    scene.render.use_persistent_data = True
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_depth = "16"
    scene.world = bpy.data.worlds.new("dark")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0
    return scene


def set_camera(scene, room, name, width):
    shot = {**SHOTS[name], **EYES.get(room, {}).get(name, {})}
    camera = bpy.data.objects.get("camera") or p.link("camera", bpy.data.cameras.new("camera"))
    w, h = shot["size"]
    camera.data.sensor_width, camera.data.sensor_fit, camera.data.lens = 36, "HORIZONTAL", shot["lens"]
    eye, look = Vector(shot["eye"]), Vector(shot["look"])
    camera.matrix_world = Matrix.Translation(eye) @ (look - eye).to_track_quat("-Z", "Y").to_matrix().to_4x4()
    scene.camera = camera
    for thing in bpy.data.objects:
        if thing.name.split(".")[0] in ("ceiling", "beam", "wall plate"):
            thing.delta_location.z = HIGH if name == "tall" else 0
        if thing.name.split(".")[0] == "rope":
            thing.scale.z = (HEIGHT + HIGH - thing.location.z) / (HEIGHT - thing.location.z) if name == "tall" else 1
    scene.render.resolution_x = width if name == "wide" else round(width * 1080 / 2240)
    scene.render.resolution_y = round(scene.render.resolution_x * h / w / 2) * 2


def show_layer(layer):
    for light in [o for o in bpy.data.objects if o.type == "LIGHT"]:
        light.hide_render = light["layer"] != layer


def far_material():
    """Paints everything with its distance from the camera."""
    material, tree, _ = p.shader("distance")
    tree.nodes.clear()
    out, glow, camera = (tree.nodes.new(k) for k in ("ShaderNodeOutputMaterial", "ShaderNodeEmission", "ShaderNodeCameraData"))
    tree.links.new(camera.outputs["View Z Depth"], glow.inputs["Strength"])
    tree.links.new(glow.outputs[0], out.inputs["Surface"])
    return material


def render(scene, place):
    started = time.perf_counter()
    scene.render.filepath = str(place)
    bpy.ops.render.render(write_still=True)
    print(f"{place.parent.name}/{place.name}: {time.perf_counter() - started:.0f} s", flush=True)


def main():
    parser = argparse.ArgumentParser(description="Renders the rooms, every light by itself.")
    parser.add_argument("--out", type=pathlib.Path, required=True)
    parser.add_argument("--rooms", default=",".join(ROOMS))
    parser.add_argument("--shots", default="wide,tall")
    parser.add_argument("--layers", default=",".join(LAYERS))
    parser.add_argument("--width", type=int, default=2240)
    parser.add_argument("--samples", type=int, default=512)
    parser.add_argument("--again", action="store_true", help="also render pictures that exist")
    args = parser.parse_args()

    for room in args.rooms.split(","):
        started = time.perf_counter()
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.preferences.addon_enable(module="cycles")
        p._pillow.clear()
        scene = set_up(args.samples)
        ROOMS[room]()
        print(f"{room} built in {time.perf_counter() - started:.0f} s", flush=True)
        for shot in args.shots.split(","):
            folder = args.out / f"{room}-{shot}"
            folder.mkdir(parents=True, exist_ok=True)
            set_camera(scene, room, shot, args.width)
            for layer in args.layers.split(","):
                place = folder / f"{layer}.exr"
                if place.exists() and not args.again:
                    continue
                show_layer(layer)
                render(scene, place)
            if not (folder / "distance.exr").exists() or args.again:
                c, view = scene.cycles, bpy.context.view_layer
                view.material_override, c.samples, c.use_denoising = far_material(), 4, False
                render(scene, folder / "distance.exr")
                view.material_override, c.samples, c.use_denoising = None, args.samples, True


if __name__ == "__main__":
    main()
