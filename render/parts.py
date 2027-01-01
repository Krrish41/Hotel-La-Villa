"""What the rooms are built from: walls with arched windows, beds with real cloth, curtains, lamps, and furniture from Poly Haven.

Metres, z is up. The back wall stands at y = 0, the camera looks along +y.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

import assets


# ---------- objects ----------

def link(name, data, material=None, place=(0, 0, 0), turn=0.0):
    thing = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(thing)
    thing.location, thing.rotation_euler = place, (0, 0, turn)
    if material:
        data.materials.clear()
        data.materials.append(material)
    return thing


def mesh(name, points, faces, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(np.asarray(points, float).tolist(), [], [list(map(int, f)) for f in faces])
    if smooth:
        data.shade_smooth()
    return data


def applied(thing):
    """Replaces the mesh of an object by what its modifiers make of it."""
    data = bpy.data.meshes.new_from_object(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    thing.modifiers.clear()
    thing.data = data
    return thing


def box(name, size, place, material, round_=0.004, turn=0.0, steps=2):
    x, y, z = np.array(size) / 2
    corners = [(i * x, j * y, k * z) for k in (-1, 1) for j in (-1, 1) for i in (-1, 1)]
    faces = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    thing = link(name, mesh(name, corners, faces), material, place, turn)
    if round_:
        edge = thing.modifiers.new("edge", "BEVEL")
        edge.width, edge.segments, edge.limit_method = round_, steps, "NONE"
        bpy.context.view_layer.update()
        applied(thing)
        thing.data.shade_smooth()
    return thing


def lathe(name, outline, material, place, sides=64):
    """Turns an outline of (radius, height) around the vertical axis."""
    n = len(outline)
    points = [(r * math.cos(a), r * math.sin(a), z) for a in np.linspace(0, 2 * np.pi, sides, endpoint=False) for r, z in outline]
    faces = [(i * n + k, ((i + 1) % sides) * n + k, ((i + 1) % sides) * n + k + 1, i * n + k + 1) for i in range(sides) for k in range(n - 1)]
    return link(name, mesh(name, points, faces, True), material, place)


def furniture(name, place, turn=0.0, height=None, scale=1.0, size="2k"):
    """A model from Poly Haven, standing on z of `place`. `turn` in degrees, `height` in metres if it should differ."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(assets.model(name, size)))
    parts = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    corners = np.array([o.matrix_world @ Vector(c) for o in parts if o.type == "MESH" for c in o.bound_box])
    low, high = corners.min(0), corners.max(0)
    if height:
        scale = height / (high[2] - low[2])
    middle = Vector(((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, low[2]))
    move = Matrix.Translation(place) @ Matrix.Rotation(math.radians(turn), 4, "Z") @ Matrix.Scale(scale, 4) @ Matrix.Translation(-middle)
    for o in parts:
        if o.parent is None:
            o.matrix_world = move @ o.matrix_world
    return parts


# ---------- materials ----------

def shader(name):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    return material, material.node_tree, material.node_tree.nodes["Principled BSDF"]


def plain(name, color, roughness=0.5, metallic=0.0, **more):
    material, _, surface = shader(name)
    surface.inputs["Base Color"].default_value = (*color, 1)
    surface.inputs["Roughness"].default_value = roughness
    surface.inputs["Metallic"].default_value = metallic
    for key, value in more.items():
        surface.inputs[key.replace("_", " ")].default_value = value
    return material


def textured(name, texture, metres, tint=None, strength=1.0, bump=0.004, gloss=None, sheen=0.0, turn=0.0, grey=False, gain=1.0):
    """A texture laid on from three sides, so no mesh needs coordinates of its own. One tile of it covers `metres`."""
    material, tree, surface = shader(name)
    nodes, links = tree.nodes, tree.links
    where = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1 / metres,) * 3
    mapping.inputs["Rotation"].default_value = (0, 0, turn)
    links.new(where.outputs["Object"], mapping.inputs["Vector"])

    def picture(kind, data=True):
        node = nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(str(assets.texture(texture, kind)), check_existing=True)
        node.projection, node.projection_blend = "BOX", 0.15
        if data:
            node.image.colorspace_settings.name = "Non-Color"
        links.new(mapping.outputs["Vector"], node.inputs["Vector"])
        return node.outputs["Color"]

    color = picture("Diffuse", data=False)
    if grey:
        bleach = nodes.new("ShaderNodeHueSaturation")
        bleach.inputs["Saturation"].default_value, bleach.inputs["Value"].default_value = 0, gain
        links.new(color, bleach.inputs["Color"])
        color = bleach.outputs["Color"]
    if tint:
        mix = nodes.new("ShaderNodeMix")
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs[0].default_value = strength
        mix.inputs[7].default_value = (*tint, 1)
        links.new(color, mix.inputs[6])
        color = mix.outputs[2]
    links.new(color, surface.inputs["Base Color"])
    if gloss is None:
        links.new(picture("Rough"), surface.inputs["Roughness"])
    else:
        surface.inputs["Roughness"].default_value = gloss
    relief = nodes.new("ShaderNodeBump")
    relief.inputs["Distance"].default_value = bump
    links.new(picture("Displacement"), relief.inputs["Height"])
    links.new(relief.outputs["Normal"], surface.inputs["Normal"])
    if sheen:
        surface.inputs["Sheen Weight"].default_value = sheen
    return material


def see_through(name, color, share):
    """Thin cloth that lets light through: curtains and lamp shades."""
    material, tree, _ = shader(name)
    tree.nodes.clear()
    out, mix, front, back = (tree.nodes.new(k) for k in ("ShaderNodeOutputMaterial", "ShaderNodeMixShader", "ShaderNodeBsdfDiffuse", "ShaderNodeBsdfTranslucent"))
    for node in (front, back):
        node.inputs["Color"].default_value = (*color, 1)
    mix.inputs[0].default_value = share
    tree.links.new(front.outputs[0], mix.inputs[1])
    tree.links.new(back.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], out.inputs["Surface"])
    return material


# ---------- the house ----------

def arch(x0, x1, z0, z1, steps=32):
    """Outline of an arched opening, from the lower left corner over the top to the lower right one."""
    r, middle = (x1 - x0) / 2, (x0 + x1) / 2
    turn = np.linspace(np.pi, 0, steps)
    return [(x0, z0)] + [(middle + r * math.cos(a), z1 - r + r * math.sin(a)) for a in turn] + [(x1, z0)]


def wall(name, width, height, thick, openings, material, matrix):
    """An upright wall with arched openings. `openings` holds (x0, x1, z0, z1). Built in x and z, `matrix` puts it in its place."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions, curve.fill_mode, curve.extrude = "2D", "BOTH", thick / 2
    for outline in [[(0, 0), (width, 0), (width, height), (0, height)]] + [arch(*o) for o in openings]:
        line = curve.splines.new("POLY")
        line.points.add(len(outline) - 1)
        line.use_cyclic_u = True
        for point, (x, z) in zip(line.points, outline):
            point.co = (x, z, 0, 1)
    thing = link(name, curve)
    bpy.context.view_layer.update()
    data = bpy.data.meshes.new_from_object(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(thing)
    thing = link(name, data, material)
    thing.matrix_world = matrix
    return thing


UPRIGHT = Matrix.Rotation(math.pi / 2, 4, "X")  # x stays, y of the curve becomes up


def curtain(name, x0, x1, top, bottom, y, material, folds, depth=0.05, seed=1, side=False):
    """Cloth that hangs in folds which get wider towards the floor."""
    random = np.random.default_rng(seed)
    across, down = 260, 40
    u, v = np.meshgrid(np.linspace(0, 1, across), np.linspace(0, 1, down))
    wave = random.uniform(0, 2 * np.pi, 4)
    phase = 2 * np.pi * folds * (u + 0.018 * np.sin(5 * u + wave[0]) * v)
    out = depth * (0.55 + 0.45 * v) * (np.sin(phase) + 0.25 * np.sin(2.3 * phase + wave[1])) + 0.03 * v * np.sin(3 * u + wave[2])
    x = x0 + (x1 - x0) * u + 0.012 * np.cos(phase) * v
    z = top + (bottom - top) * v
    points = np.stack([out + y, x, z] if side else [x, out + y, z], -1).reshape(-1, 3)
    i = np.arange(across * down).reshape(down, across)
    faces = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    return link(name, mesh(name, points, faces, True), material)


# ---------- beds ----------

def sheet(name, width, length, place, cells=0.028, turn=0.0, ripple=0.0, seed=0):
    nx, ny = int(width / cells), int(length / cells)
    x, y = np.meshgrid(np.linspace(-width / 2, width / 2, nx), np.linspace(-length / 2, length / 2, ny))
    random = np.random.default_rng(seed)
    z = ripple * sum(np.sin(random.uniform(2, 7) * x + random.uniform(2, 7) * y + random.uniform(0, 6)) for _ in range(5)) / 5
    i = np.arange(nx * ny).reshape(ny, nx)
    faces = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    return link(name, mesh(name, np.stack([x, y, z], -1).reshape(-1, 3), faces, True), None, place, turn)


def drop(thing, frames, thickness, stiffness=12.0, folding=1.2, mass=0.35, self_touch=True):
    """Lets cloth fall onto everything that has a collision modifier, and keeps the shape it ends in."""
    cloth = thing.modifiers.new("cloth", "CLOTH")
    s = cloth.settings
    s.quality, s.mass, s.air_damping = 7, mass, 1.5
    s.tension_stiffness = s.compression_stiffness = s.shear_stiffness = stiffness
    s.bending_stiffness = folding
    c = cloth.collision_settings
    c.collision_quality, c.distance_min = 3, thickness
    c.use_self_collision, c.self_distance_min = self_touch, thickness
    cloth.point_cache.frame_start, cloth.point_cache.frame_end = 1, frames
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, frames
    for frame in range(1, frames + 1):
        scene.frame_set(frame)
    applied(thing)
    scene.frame_set(1)
    return thing


def solid(thing, on, margin=0.006):
    if on:
        thing.modifiers.new("solid", "COLLISION")
        thing.collision.thickness_outer, thing.collision.cloth_friction = margin, 12
    else:
        for m in [m for m in thing.modifiers if m.type == "COLLISION"]:
            thing.modifiers.remove(m)


def puffed(thing, thickness):
    body = thing.modifiers.new("body", "SOLIDIFY")
    body.thickness, body.offset, body.use_even_offset = thickness, 1, True
    fine = thing.modifiers.new("fine", "SUBSURF")
    fine.levels = fine.render_levels = 1
    bpy.context.view_layer.update()
    applied(thing)
    thing.data.shade_smooth()
    return thing


_pillow = {}


def pillow(width, length, material, place, lean=0.0, turn=0.0, tilt=0.0, seed=0):
    """Two sheets sewn together and blown up by the cloth simulation, once per size."""
    key = (width, length)
    if key not in _pillow:
        nx, ny = 44, 32
        x, y = np.meshgrid(np.linspace(-width / 2, width / 2, nx), np.linspace(-length / 2, length / 2, ny))
        flat = np.stack([x, y, np.zeros_like(x)], -1).reshape(-1, 3)
        i = np.arange(nx * ny).reshape(ny, nx)
        rim = np.zeros((ny, nx), bool)
        rim[0], rim[-1], rim[:, 0], rim[:, -1] = True, True, True, True
        lower = i.copy()
        lower[~rim] = nx * ny + np.arange((~rim).sum())
        points = np.concatenate([flat + [0, 0, 0.004] * (~rim).reshape(-1, 1), flat[~rim.reshape(-1)] - [0, 0, 0.004]])
        quads = lambda g: np.stack([g[:-1, :-1], g[:-1, 1:], g[1:, 1:], g[1:, :-1]], -1).reshape(-1, 4)
        thing = link("pillow", mesh("pillow", points, np.concatenate([quads(i), quads(lower)[:, ::-1]]), True))
        cloth = thing.modifiers.new("cloth", "CLOTH")
        s = cloth.settings
        s.quality, s.mass, s.use_pressure, s.uniform_pressure_force = 8, 0.3, True, 4.5
        s.tension_stiffness = s.compression_stiffness = s.shear_stiffness = 9
        s.bending_stiffness, s.effector_weights.gravity = 0.25, 0
        cloth.collision_settings.use_collision = False
        cloth.point_cache.frame_end = 45
        scene = bpy.context.scene
        scene.frame_start, scene.frame_end = 1, 45
        for frame in range(1, 46):
            scene.frame_set(frame)
        applied(thing)
        scene.frame_set(1)
        fine = thing.modifiers.new("fine", "SUBSURF")
        fine.levels = fine.render_levels = 1
        bpy.context.view_layer.update()
        applied(thing)
        thing.data.shade_smooth()
        _pillow[key] = thing.data
        bpy.data.objects.remove(thing)
    thing = link("pillow", _pillow[key].copy(), material)
    thing.matrix_world = (
        Matrix.Translation(place) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(lean, 4, "X") @ Matrix.Rotation(tilt, 4, "Y")
    )
    return thing


def bed(x, width, looks, y=0.0, length=2.05, pillows=2, seed=3, headboard=1.25):
    """A bed with its head at the back wall. `looks` holds the materials wood, linen, cover, throw and cushion."""
    base, mattress_top = 0.30, 0.58
    middle = y - 0.10 - length / 2
    # The headboard ends in a flat arch, like the windows.
    board = [(-width / 2 - 0.07, 0.0)] + [
        (width / 2 * 1.07 * math.sin(a), headboard - 0.16 + 0.16 * math.cos(a) ** 0.8 if abs(a) < 1.57 else headboard - 0.16)
        for a in np.linspace(-np.pi / 2 + 0.001, np.pi / 2 - 0.001, 40)
    ] + [(width / 2 + 0.07, 0.0)]
    n = len(board)
    points = [(px, d, pz) for d in (-0.03, 0.03) for px, pz in board]
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(k, k + n, (k + 1) % n + n, (k + 1) % n) for k in range(n)]
    head = link("headboard", mesh("headboard", points, faces), looks["wood"], (x, y - 0.05, 0))
    edge = head.modifiers.new("edge", "BEVEL")
    edge.width, edge.segments = 0.012, 3
    bpy.context.view_layer.update()
    applied(head)

    box("bed frame", (width + 0.06, length, 0.16), (x, middle, base - 0.05), looks["wood"], 0.012)
    for sx in (-1, 1):
        box("bed foot", (0.07, 0.07, base - 0.1), (x + sx * (width / 2 - 0.06), middle - length / 2 + 0.08, (base - 0.1) / 2), looks["wood"], 0.008)
    mattress = box("mattress", (width, length - 0.04, mattress_top - base), (x, middle, (mattress_top + base) / 2), looks["linen"], 0.055, steps=5)
    solid(mattress, True)
    frame = box("stop", (width + 0.05, length, 0.2), (x, middle, base - 0.06), None, 0.01)
    solid(frame, True)

    covered = length * 0.74
    cover = sheet("cover", width + 0.62, covered + 0.28, (x + 0.015, middle - length / 2 + covered / 2 - 0.14, mattress_top + 0.05), ripple=0.03, seed=seed)
    drop(cover, 60, 0.012)
    cover.data.materials.append(looks["cover"])
    puffed(cover, 0.022)

    solid(cover, True, 0.004)
    throw = sheet("throw", width + 0.55, 0.62, (x - 0.01, middle - length / 2 + 0.42, mattress_top + 0.11), turn=0.03, ripple=0.012, seed=seed + 5)
    drop(throw, 55, 0.006, folding=0.5)
    throw.data.materials.append(looks["throw"])
    puffed(throw, 0.008)
    for thing in (mattress, cover):
        solid(thing, False)
    bpy.data.objects.remove(frame)

    places = [0.0] if pillows == 1 else [-width / 4 - 0.005, width / 4 + 0.005]
    random = np.random.default_rng(seed)
    for k, px in enumerate(places):
        pillow(0.68, 0.46, looks["linen"], (x + px, y - 0.34, mattress_top + 0.19), math.radians(52), random.uniform(-0.05, 0.05), seed=k)
    pillow(0.50, 0.32, looks["cushion"], (x + random.uniform(-0.05, 0.05), y - 0.58, mattress_top + 0.20), math.radians(48), 0.06, seed=7)


# ---------- lamps ----------

def table_lamp(place, base, shade, power, height=0.46):
    """Returns the light inside, which belongs to the layer "lamps"."""
    x, y, z = place
    h = height
    lathe("lamp base", [(0, 0), (0.07, 0), (0.075, 0.012), (0.05, 0.03), (0.075, 0.10), (0.085, 0.16), (0.06, 0.22), (0.018, 0.25), (0.012, h * 0.62), (0, h * 0.62)], base, place)
    lathe("lamp shade", [(0.15, h * 0.52), (0.105, h)], shade, place)
    return bulb((x, y, z + h * 0.74), power, 0.03)


def bulb(place, power, radius=0.03, color=(1.0, 0.66, 0.35)):
    data = bpy.data.lights.new("bulb", "POINT")
    data.energy, data.shadow_soft_size, data.color = power, radius, color
    light = link("bulb", data, place=place)
    light["layer"] = "lamps"
    return light


def picture(place, width, height, paper, frame, shapes):
    """A framed print on the back wall. `shapes` are (outline, material) in shares of the picture."""
    x, y, z = place
    box("frame", (width + 0.05, 0.03, height + 0.05), (x, y - 0.015, z), frame, 0.004)
    box("paper", (width, 0.008, height), (x, y - 0.032, z), paper, 0)
    for k, (outline, material) in enumerate(shapes):
        points = [(x + (u - 0.5) * width, y - 0.0375 - 0.0005 * k, z + (v - 0.5) * height) for u, v in outline]
        link("print", mesh("print", points, [tuple(range(len(points)))]), material)
