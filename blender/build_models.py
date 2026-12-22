"""
Builds the BINUS SPORT hero models in Blender and exports them as .glb.

Run headless from the project root:
    blender --background --factory-startup --python blender/build_models.py -- public/models

Everything is generated from code (geometry, textures, shape keys), so the models can be
rebuilt exactly. Units are metres. Blender is Z-up; the glTF exporter converts to Y-up.
Sizes match src/components/landing/court/geometry.ts and physics.ts.
"""

import math
import os
import sys

import bmesh
import bpy
import numpy as np

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "public/models"
os.makedirs(OUT, exist_ok=True)
RNG = np.random.default_rng(7)


# ---------------------------------------------------------------- helpers

def reset_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.curves):
        for item in list(block):
            block.remove(item)


def srgb(hex_colour):
    h = hex_colour.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255 for i in (0, 2, 4))


def linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(name, colour="#ffffff", roughness=0.5, metallic=0.0, alpha=1.0, image=None, normal=None, alpha_image=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    r, g, b = (linear(c) for c in srgb(colour))
    bsdf.inputs["Base Color"].default_value = (r, g, b, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Alpha"].default_value = alpha
    if image is not None:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = image
        links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha_image:
            links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    if normal is not None:
        ntex = nodes.new("ShaderNodeTexImage")
        ntex.image = normal
        nmap = nodes.new("ShaderNodeNormalMap")
        links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def image_from_array(name, rgba, file_format="JPEG", non_color=False):
    """rgba: float array (H, W, 4) in 0..1, row 0 = bottom (Blender's pixel order)."""
    h, w, _ = rgba.shape
    img = bpy.data.images.new(name, w, h, alpha=file_format == "PNG")
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.file_format = file_format
    img.pack()
    return img


def link(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def mesh_object(name, verts, faces, uvs=None, mat=None, smooth=True, parent=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    if uvs is not None:
        layer = me.uv_layers.new(name="UVMap")
        for poly in me.polygons:
            for li, vi in zip(poly.loop_indices, poly.vertices):
                layer.data[li].uv = uvs[vi]
    me.update()
    if smooth:
        me.shade_smooth() if hasattr(me, "shade_smooth") else [setattr(p, "use_smooth", True) for p in me.polygons]
    obj = bpy.data.objects.new(name, me)
    if mat is not None:
        obj.data.materials.append(mat)
    return link(obj, parent)


def primitive(kind, name, mat=None, parent=None, **kwargs):
    getattr(bpy.ops.mesh, f"primitive_{kind}_add")(**kwargs)
    obj = bpy.context.active_object
    obj.name = name
    if mat is not None:
        obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    return obj


def box(name, size, location, mat, parent=None):
    obj = primitive("cube", name, mat, parent, size=1, location=location)
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj


def cylinder(name, radius, depth, location, mat, parent=None, rotation=(0, 0, 0), vertices=24):
    return primitive(
        "cylinder", name, mat, parent, radius=radius, depth=depth, location=location, rotation=rotation, vertices=vertices
    )


def tubes(name, polylines, radius, mat, parent=None):
    """Polylines -> one mesh of round tubes (curve bevel, converted to mesh)."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 1
    for pts in polylines:
        spline = curve.splines.new("POLY")
        spline.points.add(len(pts) - 1)
        for p, co in zip(spline.points, pts):
            p.co = (*co, 1)
    obj = link(bpy.data.objects.new(name, curve), parent)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.active_object
    obj.data.materials.append(mat)
    return obj


def add_shape_key(obj, name, transform):
    """Basis + one shape key whose vertex positions come from transform(co) -> co."""
    if obj.data.shape_keys is None:
        obj.shape_key_add(name="Basis")
    key = obj.shape_key_add(name=name)
    for i, v in enumerate(obj.data.vertices):
        key.data[i].co = transform(v.co.copy())
    return key


def export(path, root):
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for child in root.children_recursive:
        child.select_set(True)
    wanted = dict(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_morph=True,
        export_morph_normal=True,
        export_image_format="AUTO",
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_cameras=False,
        export_lights=False,
    )
    known = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    bpy.ops.export_scene.gltf(**{k: v for k, v in wanted.items() if k in known})
    print(f"exported {path} ({os.path.getsize(path) / 1024:.0f} KB)")


# ---------------------------------------------------------------- balls

TEX_W, TEX_H = 1024, 512


def sphere_dirs(w, h):
    """Unit directions for every texel of an equirect map whose row 0 is the south pole."""
    u = (np.arange(w) + 0.5) / w
    v = (np.arange(h) + 0.5) / h
    lon = u[None, :] * 2 * np.pi
    lat = -np.pi / 2 + v[:, None] * np.pi
    x = np.cos(lat) * np.cos(lon)
    y = np.cos(lat) * np.sin(lon)
    z = np.sin(lat) * np.ones_like(lon)
    return x, y, z, lat


def blur(a, passes=1):
    for _ in range(passes):
        a = (a + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 5
    return a


def normal_map(height_m, radius, lat):
    """Tangent-space normal map from a height field in metres (u = east, v = north)."""
    h, w = height_m.shape
    dx = 2 * np.pi * radius * np.maximum(np.cos(lat), 0.05) / w
    dy = np.pi * radius / h
    gx = (np.roll(height_m, -1, 1) - np.roll(height_m, 1, 1)) / (2 * dx)
    gy = (np.roll(height_m, -1, 0) - np.roll(height_m, 1, 0)) / (2 * dy)
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return np.concatenate([n * 0.5 + 0.5, np.ones((h, w, 1))], -1)


def rgba(rgb):
    return np.concatenate([rgb, np.ones(rgb.shape[:2] + (1,))], -1)


def sphere_mesh(name, radius, mat, segments=96, rings=48):
    verts, uvs, faces = [], [], []
    for j in range(rings + 1):
        v = j / rings
        lat = -math.pi / 2 + v * math.pi
        for i in range(segments + 1):
            u = i / segments
            lon = u * 2 * math.pi
            verts.append((radius * math.cos(lat) * math.cos(lon), radius * math.cos(lat) * math.sin(lon), radius * math.sin(lat)))
            uvs.append((u, v))
    row = segments + 1
    for j in range(rings):
        for i in range(segments):
            a, b = j * row + i, j * row + i + 1
            c, d = (j + 1) * row + i + 1, (j + 1) * row + i
            faces.append((a, b, c, d))
    return mesh_object(name, verts, faces, uvs, mat)


def basketball():
    r = 0.12
    x, y, z, lat = sphere_dirs(TEX_W, TEX_H)
    seam = np.minimum.reduce([np.abs(z), np.abs(y), np.abs(np.abs(x) - 0.62)])
    pebble = blur((RNG.random((TEX_H, TEX_W)) > 0.55).astype(float), 1)
    groove = np.exp(-((seam / 0.013) ** 2))
    height = -0.0011 * groove + 0.00012 * pebble
    tone = 0.9 + 0.1 * blur(RNG.random((TEX_H, TEX_W)), 3)
    base = np.stack([0.84 * tone, 0.40 * tone, 0.12 * tone], -1)
    colour = np.where((seam < 0.011)[..., None], np.array([0.09, 0.05, 0.03]), base)
    img = image_from_array("basketball_color", rgba(colour))
    nrm = image_from_array("basketball_normal", normal_map(height, r, lat), non_color=True)
    return sphere_mesh("Basketball", r, material("basketball", roughness=0.72, image=img, normal=nrm))


PHI = (1 + 5 ** 0.5) / 2


def unit(v):
    v = np.array(v, dtype=float)
    return v / np.linalg.norm(v)


def futsal():
    r = 0.1
    pents, hexes = [], []
    for a in (-1, 1):
        for b in (-1, 1):
            pents += [unit((0, a, b * PHI)), unit((a, b * PHI, 0)), unit((b * PHI, 0, a))]
            hexes += [unit((0, a / PHI, b * PHI)), unit((a / PHI, b * PHI, 0)), unit((b * PHI, 0, a / PHI))]
            for c in (-1, 1):
                hexes.append(unit((a, b, c)))
    centres = np.array(pents + hexes, dtype=np.float32)
    dist = np.array([2.2270] * 12 + [2.1029] * 20, dtype=np.float32)
    x, y, z, lat = sphere_dirs(TEX_W, TEX_H)
    d = np.stack([x, y, z], -1).astype(np.float32)
    score = np.tensordot(d, centres.T, axes=1) / dist  # (H, W, 32)
    order = np.argsort(score, axis=-1)
    best = np.take_along_axis(score, order[..., -1:], -1)[..., 0]
    second = np.take_along_axis(score, order[..., -2:-1], -1)[..., 0]
    is_pent = order[..., -1] < 12
    gap = best - second
    colour = np.where(is_pent[..., None], np.array([0.08, 0.085, 0.1]), np.array([0.96, 0.96, 0.94]))
    colour = np.where((gap < 0.0018)[..., None], np.array([0.35, 0.35, 0.37]), colour)
    height = -0.0008 * np.exp(-((gap / 0.0035) ** 2))
    img = image_from_array("futsal_color", rgba(colour))
    nrm = image_from_array("futsal_normal", normal_map(height, r, lat), non_color=True)
    return sphere_mesh("FutsalBall", r, material("futsal", roughness=0.3, image=img, normal=nrm))


def volleyball():
    r = 0.105
    x, y, z, lat = sphere_dirs(TEX_W, TEX_H)
    ax, ay, az = np.abs(x), np.abs(y), np.abs(z)
    on_x = (ax >= ay) & (ax >= az)
    on_y = ~on_x & (ay >= az)
    s = np.where(on_x, y / np.maximum(ax, 1e-6), np.where(on_y, z / np.maximum(ay, 1e-6), x / np.maximum(az, 1e-6)))
    top = np.maximum.reduce([ax, ay, az])
    nxt = np.where(on_x, np.maximum(ay, az), np.where(on_y, np.maximum(ax, az), np.maximum(ax, ay)))
    stripe = np.where(s < -1 / 3, 0, np.where(s < 1 / 3, 1, 2))
    Y, B, W = np.array([0.95, 0.75, 0.14]), np.array([0.1, 0.33, 0.68]), np.array([0.96, 0.95, 0.91])
    palette = {0: [B, Y, B], 1: [Y, W, Y], 2: [W, B, W]}
    axis = np.where(on_x, 0, np.where(on_y, 1, 2))
    colour = np.zeros(x.shape + (3,))
    for a in range(3):
        for k in range(3):
            mask = (axis == a) & (stripe == k)
            colour[mask] = palette[a][k]
    seam = np.minimum(top - nxt, np.abs(np.abs(s) - 1 / 3) * top)
    colour = np.where((seam < 0.008)[..., None], np.array([0.45, 0.42, 0.36]), colour)
    height = -0.0009 * np.exp(-((seam / 0.012) ** 2))
    img = image_from_array("volleyball_color", rgba(colour))
    nrm = image_from_array("volleyball_normal", normal_map(height, r, lat), non_color=True)
    return sphere_mesh("Volleyball", r, material("volleyball", roughness=0.45, image=img, normal=nrm))


def shuttlecock():
    """Cork down at the origin (-Z), feather skirt opening toward +Z. Real size: ~8.5 cm tall."""
    root = bpy.data.objects.new("Shuttlecock", None)
    link(root)
    cork_mat = material("cork", "#f3efe6", roughness=0.85)
    band_mat = material("band", "#0095d9", roughness=0.45)
    quill_mat = material("quill", "#d9d3c6", roughness=0.6)
    thread_mat = material("thread", "#1f2933", roughness=0.7)

    cork = primitive("uv_sphere", "Cork", cork_mat, root, radius=0.0125, segments=32, ring_count=16)
    bm = bmesh.new()
    bm.from_mesh(cork.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > 0.0005], context="VERTS")
    bm.to_mesh(cork.data)
    bm.free()
    cylinder("CorkBody", 0.0125, 0.012, (0, 0, 0.006), cork_mat, root, vertices=32)
    cylinder("Band", 0.0128, 0.004, (0, 0, 0.0105), band_mat, root, vertices=32)

    # Feather vane texture: white tapered blade with rounded tip, grey shaft.
    fw, fh = 128, 512
    u = (np.arange(fw) + 0.5) / fw - 0.5
    v = (np.arange(fh) + 0.5) / fh
    half = 0.18 + 0.30 * v[:, None] ** 0.6
    tip = np.clip((1 - v[:, None]) / 0.08, 0, 1)
    inside = np.abs(u[None, :]) < half * np.sqrt(tip)
    alpha = inside.astype(float)
    shade = 0.93 + 0.05 * np.cos(u[None, :] * 9)
    rgb = np.stack([shade, shade, shade * 0.98], -1) * np.ones((fh, fw, 1))
    shaft = np.abs(u[None, :]) < 0.035
    rgb = np.where(shaft[..., None], np.array([0.78, 0.75, 0.69]), rgb)
    feather_img = image_from_array("feather", np.concatenate([rgb, alpha[..., None]], -1), file_format="PNG")
    feather_mat = material("feather", image=feather_img, alpha_image=True, roughness=0.75)

    n = 16
    r0, r1, z0, z1 = 0.0128, 0.033, 0.012, 0.085
    verts, faces, uvs = [], [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        width = 2 * math.pi * r1 / n * 0.62
        ca, sa = math.cos(a), math.sin(a)
        tx, ty = -sa, ca
        k = len(verts)
        for (rr, zz, w, vv) in ((r0, z0, width * 0.25, 0.0), (r1, z1, width, 1.0)):
            cx, cy = rr * ca, rr * sa
            verts += [(cx - tx * w / 2, cy - ty * w / 2, zz), (cx + tx * w / 2, cy + ty * w / 2, zz)]
            uvs += [(0.0, vv), (1.0, vv)]
        faces.append((k, k + 1, k + 3, k + 2))
    mesh_object("Feathers", verts, faces, uvs, feather_mat, smooth=False, parent=root)

    tubes(
        "Quills",
        [[(r0 * math.cos(2 * math.pi * i / n), r0 * math.sin(2 * math.pi * i / n), z0),
          (r1 * 0.97 * math.cos(2 * math.pi * i / n), r1 * 0.97 * math.sin(2 * math.pi * i / n), z1 - 0.004)]
         for i in range(n)],
        0.0006, quill_mat, root,
    )
    for name, zz in (("ThreadLow", 0.032), ("ThreadHigh", 0.05)):
        f = (zz - z0) / (z1 - z0)
        rr = r0 + (r1 - r0) * f
        primitive("torus", name, thread_mat, root, major_radius=rr, minor_radius=0.0006, location=(0, 0, zz),
                  major_segments=48, minor_segments=6)
    return root


# ---------------------------------------------------------------- equipment

RING_Z = 3.05
RING_R = 0.225
BOARD_OFFSET = 0.376  # ring centre to backboard face, metres (geometry.ts: BACKBOARD_X - RING.x)
NET_DEPTH = 0.42


def hoop():
    """Right-hand hoop. Ring centre at local (0, 0, 3.05); the board is at +X."""
    root = bpy.data.objects.new("Hoop", None)
    link(root)
    glass = material("glass", "#ffffff", roughness=0.05, alpha=0.32)
    white = material("frame", "#f4f6f9", roughness=0.4)
    orange = material("ring", "#f26a10", roughness=0.3, metallic=0.6)
    steel = material("steel", "#8d99aa", roughness=0.35, metallic=0.7)
    pad = material("pad", "#0095d9", roughness=0.8)
    net_mat = material("net", "#ffffff", roughness=0.85)

    bx = BOARD_OFFSET + 0.015
    box("Backboard", (0.03, 1.8, 1.05), (bx, 0, 2.9 + 0.525), glass, root)
    for name, size, loc in (
        ("FrameTop", (0.04, 1.84, 0.05), (bx, 0, 3.95)),
        ("FrameBottom", (0.04, 1.84, 0.05), (bx, 0, 2.9)),
        ("FrameLeft", (0.04, 0.05, 1.05), (bx, -0.9, 3.425)),
        ("FrameRight", (0.04, 0.05, 1.05), (bx, 0.9, 3.425)),
    ):
        box(name, size, loc, white, root)
    tx = BOARD_OFFSET - 0.003
    for name, size, loc in (
        ("TargetTop", (0.006, 0.59, 0.05), (tx, 0, RING_Z + 0.45)),
        ("TargetBottom", (0.006, 0.59, 0.05), (tx, 0, RING_Z + 0.025)),
        ("TargetLeft", (0.006, 0.05, 0.45), (tx, -0.27, RING_Z + 0.24)),
        ("TargetRight", (0.006, 0.05, 0.45), (tx, 0.27, RING_Z + 0.24)),
    ):
        box(name, size, loc, orange, root)

    primitive("torus", "Ring", orange, root, major_radius=RING_R, minor_radius=0.01, location=(0, 0, RING_Z),
              major_segments=64, minor_segments=12)
    box("RingBracket", (BOARD_OFFSET - RING_R + 0.02, 0.12, 0.03), ((RING_R + BOARD_OFFSET) / 2, 0, RING_Z - 0.01), orange, root)

    pole_x = BOARD_OFFSET + 1.2 + 1.1
    cylinder("Pole", 0.09, 3.5, (pole_x, 0, 1.75), steel, root, vertices=32)
    box("ArmTop", (pole_x - bx, 0.12, 0.12), ((pole_x + bx) / 2, 0, 3.55), steel, root)
    box("ArmLow", (pole_x - bx, 0.1, 0.1), ((pole_x + bx) / 2, 0, 3.05), steel, root)
    box("Base", (1.5, 1.2, 0.36), (pole_x + 0.35, 0, 0.18), steel, root)
    box("BasePad", (1.56, 1.26, 0.5), (pole_x + 0.35, 0, 0.61), pad, root)
    cylinder("PolePad", 0.15, 1.7, (pole_x, 0, 1.2), pad, root, vertices=32)

    # Diamond net: 12 strands crossing over 5 rows, hanging NET_DEPTH below the ring.
    strands, rows = 12, 5

    def point(s, row):
        f = row / rows
        rad = RING_R * (1 - f * 0.42)
        ang = 2 * math.pi * s / strands + (row % 2) * math.pi / strands
        return (rad * math.cos(ang), rad * math.sin(ang), RING_Z - NET_DEPTH * f)

    # Odd rows sit half a step round, so stepping the index every other row gives a diagonal;
    # one family spirals each way and their crossings form the diamonds.
    lines = []
    for s in range(strands):
        lines.append([point((s + r // 2) % strands, r) for r in range(rows + 1)])
        lines.append([point((s - (r + 1) // 2) % strands, r) for r in range(rows + 1)])
    net = tubes("Net", lines, 0.004, net_mat, root)

    def pull(co):
        f = max(0.0, min(1.0, (RING_Z - co.z) / NET_DEPTH))
        base = 1 - f * 0.42
        stretched = 1 - f * 0.6
        scale = stretched / base if base > 0 else 1
        co.x *= scale
        co.y *= scale
        co.z = RING_Z - (RING_Z - co.z) * 1.35
        return co

    add_shape_key(net, "pull", pull)
    return root


def goal():
    """Right-hand futsal goal: mouth on the goal line at local x = 0, net box to +X."""
    root = bpy.data.objects.new("Goal", None)
    link(root)
    white = material("goalframe", "#f4f6f9", roughness=0.35)
    stripe = material("goalstripe", "#0095d9", roughness=0.4)
    net_mat = material("net", "#ffffff", roughness=0.85)
    half, height, depth = 1.5, 2.0, 1.0

    for y in (-half, half):
        cylinder(f"Post{y:+.0f}", 0.04, height, (0, y, height / 2), white, root)
        for k in range(4):
            cylinder(f"Stripe{y:+.0f}{k}", 0.041, 0.2, (0, y, 0.3 + k * 0.45), stripe, root)
    cylinder("Crossbar", 0.04, 2 * half, (0, 0, height), white, root, rotation=(math.pi / 2, 0, 0))
    for k in range(5):
        cylinder(f"BarStripe{k}", 0.041, 0.2, (0, -1.2 + k * 0.6, height), stripe, root, rotation=(math.pi / 2, 0, 0))
    cylinder("GroundBack", 0.025, 2 * half, (depth, 0, 0.025), white, root, rotation=(math.pi / 2, 0, 0))
    for y in (-half, half):
        cylinder(f"GroundSide{y:+.0f}", 0.025, depth, (depth / 2, y, 0.025), white, root, rotation=(0, math.pi / 2, 0))
        # Stay from the crossbar corner (x=0, top) down to the back ground frame (x=depth, floor):
        # tilt the cylinder's +Z axis toward -X so its top end sits at the goal mouth.
        stay_len = math.hypot(depth, height)
        cylinder(f"Stay{y:+.0f}", 0.02, stay_len, (depth / 2, y, height / 2), white, root,
                 rotation=(0, -math.atan2(depth, height), 0))

    cell = 0.12
    lines = []
    ys = np.arange(-half, half + 1e-6, cell)
    zs = np.arange(0, height + 1e-6, cell)
    xs = np.arange(0, depth + 1e-6, cell)
    for y in ys:  # back panel verticals + roof lines
        lines.append([(depth, y, 0), (depth, y, height * 0.72)])
        lines.append([(0, y, height), (depth, y, height * 0.72)])
    for z in zs[zs <= height * 0.72 + 1e-6]:
        lines.append([(depth, -half, z), (depth, half, z)])
    for x in xs:
        roof_z = height - (height * 0.28) * (x / depth)
        lines.append([(x, -half, roof_z), (x, half, roof_z)])
        for y in (-half, half):
            lines.append([(x, y, 0), (x, y, roof_z)])
    for z in zs:
        for y in (-half, half):
            lines.append([(0, y, min(z, height)), (depth, y, min(z, height * 0.72))])
    net = tubes("GoalNet", lines, 0.004, net_mat, root)

    def bulge(co):
        if co.x > depth * 0.45:
            w = math.exp(-((co.y) ** 2 + (co.z - 0.6) ** 2) / 0.45) * ((co.x - depth * 0.45) / (depth * 0.55))
            co.x += 0.42 * w
        return co

    add_shape_key(net, "bulge", bulge)
    return root


# ---------------------------------------------------------------- build

BUILDERS = {
    "basketball": basketball,
    "futsal": futsal,
    "volleyball": volleyball,
    "shuttlecock": shuttlecock,
    "hoop": hoop,
    "goal": goal,
}

for name, build in BUILDERS.items():
    reset_scene()
    obj = build()
    if obj.type != "EMPTY":
        root = bpy.data.objects.new(name, None)
        link(root)
        obj.parent = root
        obj = root
    export(os.path.join(OUT, f"{name}.glb"), obj)

print("done")
