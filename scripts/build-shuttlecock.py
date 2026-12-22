import math
import os
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

REPO_ROOT = r"c:\Users\senduu\Documents\coolyeah2\binus-sport-source\binus-sport"
GLB_OUT = os.path.join(REPO_ROOT, "public", "models", "custom", "shuttlecock-blender.glb")
SCRATCH_DIR = r"C:\Users\senduu\.gemini\antigravity\brain\c6a830d3-4585-43c9-b2e1-21325a9b03b5\scratch"
BLEND_OUT = os.path.join(SCRATCH_DIR, "shuttlecock.blend")
PREVIEW_OUT = os.path.join(SCRATCH_DIR, "blender_shuttlecock_preview.png")


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_material(name: str, rgba: tuple, roughness: float, metallic: float = 0.0, spec: float = 0.4):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec
    return mat


def create_feather_texture() -> bpy.types.Image:
    w, h = 256, 512
    img = bpy.data.images.new("FeatherVaneTex", width=w, height=h, alpha=False)
    pixels = [0.0] * (w * h * 4)

    for y in range(h):
        v = y / (h - 1)  # 0 at stem root, 1 at feather crown tip
        for x in range(w):
            u = x / (w - 1)  # 0 left edge, 1 right edge
            center_dist = abs(u - 0.5) * 2.0

            # Warm ivory-white feather surface with subtle pearl highlight
            r = 0.96 - 0.04 * (1.0 - v)
            g = 0.96 - 0.04 * (1.0 - v)
            b = 0.95 - 0.02 * (1.0 - v)

            # Subtle central rachis shadow groove
            if center_dist < 0.06:
                rachis = 1.0 - (center_dist / 0.06)
                r -= 0.045 * rachis
                g -= 0.045 * rachis
                b -= 0.035 * rachis

            # Delicate diagonal barb grain pattern
            diag = (u - 0.5) * 26.0 + v * 46.0 if u >= 0.5 else (0.5 - u) * 26.0 + v * 46.0
            barb = 0.5 + 0.5 * math.sin(diag * math.pi)
            grain = 0.024 * barb
            r -= grain
            g -= grain
            b -= grain * 0.85

            # Soft muted rim shadow so overlapping feathers stay crisp on white/cream UI
            if center_dist > 0.88 or v > 0.96:
                edge_t = max((center_dist - 0.88) / 0.12, (v - 0.96) / 0.04, 0.0)
                rim = 0.14 * min(edge_t, 1.0)
                r -= rim
                g -= rim * 0.95
                b -= rim * 0.82

            idx = (y * w + x) * 4
            pixels[idx] = max(0.0, min(1.0, r))
            pixels[idx + 1] = max(0.0, min(1.0, g))
            pixels[idx + 2] = max(0.0, min(1.0, b))
            pixels[idx + 3] = 1.0

    img.pixels.foreach_set(pixels)
    img.pack()
    return img


def make_feather_material(tex_img: bpy.types.Image):
    mat = make_pbr_material("FeatherWhite", (0.97, 0.97, 0.96, 1.0), roughness=0.66, metallic=0.0, spec=0.35)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.image = tex_img
    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def set_smooth(mesh: bpy.types.Mesh):
    if len(mesh.polygons) > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()


def build_lathe_object(name: str, profile_rz: list[tuple[float, float]], mat, steps: int = 64, parent=None):
    bm = bmesh.new()
    verts = [bm.verts.new((r, 0.0, z)) for r, z in profile_rz]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]

    bmesh.ops.spin(
        bm,
        geom=verts + edges,
        cent=(0.0, 0.0, 0.0),
        axis=(0.0, 0.0, 1.0),
        angle=math.tau,
        steps=steps,
        use_merge=True,
    )
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def build_cork_and_collar(root, mat_cork, mat_red, mat_dark):
    # Rounded bottom dome (r=0.0138m centered at z=0.0138m) -> shoulder up to z=0.0252m
    cork_profile = []
    dome_r = 0.0138
    dome_steps = 16
    for i in range(dome_steps + 1):
        ang = -math.pi * 0.5 + (math.pi * 0.5) * (i / dome_steps)
        r = max(0.0, dome_r * math.cos(ang))
        z = dome_r + dome_r * math.sin(ang)
        cork_profile.append((r, z))

    # Shoulder gently rising above equator + chamfered top rim + flat top
    cork_profile.extend([
        (0.0140, 0.0176),
        (0.0144, 0.0245),
        (0.0139, 0.0252),
        (0.0, 0.0252),
    ])
    build_lathe_object("CorkBase", cork_profile, mat_cork, steps=64, parent=root)

    # Recessed dark inner floor disc at top of cork for crisp natural inner shadow contrast
    dark_disc_profile = [
        (0.0, 0.0253),
        (0.0131, 0.0253),
        (0.0131, 0.0249),
    ]
    build_lathe_object("CorkInnerCap", dark_disc_profile, mat_dark, steps=48, parent=root)

    # Snug crimson-red collar band (z=0.0178 to 0.0244) with rounded lips
    collar_profile = [
        (0.0141, 0.0179),
        (0.01465, 0.0183),
        (0.01485, 0.0211),
        (0.01495, 0.0239),
        (0.0145, 0.0243),
    ]
    build_lathe_object("CollarBandRed", collar_profile, mat_red, steps=64, parent=root)

    # Thin crisp dark trim rings bordering top & bottom edges of crimson band + base glue seam
    trim_bottom = [
        (0.0140, 0.0172),
        (0.01455, 0.0172),
        (0.01455, 0.0179),
        (0.0141, 0.0179),
    ]
    build_lathe_object("CollarTrimBottom", trim_bottom, mat_dark, steps=64, parent=root)

    trim_top = [
        (0.01435, 0.0243),
        (0.01485, 0.0243),
        (0.01465, 0.0251),
        (0.01415, 0.0251),
    ]
    build_lathe_object("CollarTrimTop", trim_top, mat_dark, steps=64, parent=root)


def build_feather_mesh_data(mat_quill, mat_feather) -> tuple[bpy.types.Mesh, bpy.types.Mesh]:
    # Quill shaft in local feather coordinates (z from 0 to 0.066, bowing slightly +x outward)
    quill_len = 0.066
    rings = 14
    segs = 10
    bm_q = bmesh.new()
    ring_verts = []
    for i in range(rings + 1):
        t = i / rings
        z = t * quill_len
        x_bow = 0.0018 * (t * t)
        r = 0.00105 * (1.0 - 0.68 * t)
        row = []
        for s in range(segs):
            a = (s / segs) * math.tau
            v = bm_q.verts.new((x_bow + r * math.cos(a), r * math.sin(a), z))
            row.append(v)
        ring_verts.append(row)

    for i in range(rings):
        for s in range(segs):
            ns = (s + 1) % segs
            bm_q.faces.new((
                ring_verts[i][s],
                ring_verts[i][ns],
                ring_verts[i + 1][ns],
                ring_verts[i + 1][s],
            ))
    bmesh.ops.contextual_create(bm_q, geom=ring_verts[0])
    bmesh.ops.contextual_create(bm_q, geom=ring_verts[-1])
    bmesh.ops.recalc_face_normals(bm_q, faces=bm_q.faces)

    quill_mesh = bpy.data.meshes.new("FeatherQuillMesh")
    bm_q.to_mesh(quill_mesh)
    bm_q.free()
    set_smooth(quill_mesh)
    quill_mesh.materials.append(mat_quill)

    # 3D cupped asymmetric feather vane lofted from t=0.29 to 1.0 (open clean lower stems below)
    stations = 14
    across = 7  # u in [-1, 1]
    bm_v = bmesh.new()
    uv_layer = bm_v.loops.layers.uv.new("UVMap")
    v_grid = []

    for i in range(stations + 1):
        f = i / stations
        t = 0.29 + f * 0.71
        z = t * quill_len
        x_bow = 0.0018 * (t * t)

        # Asymmetric natural goose feather profile: broad rounded crown matching tournament shuttles
        if f < 0.76:
            env = math.pow(math.sin((f / 0.76) * math.pi * 0.5), 0.70)
            half_w = 0.0012 + env * 0.0068
        else:
            tip_t = (f - 0.76) / 0.24
            half_w = 0.0080 * math.sqrt(max(0.05, 1.0 - tip_t * tip_t * 0.92))

        row = []
        for j in range(across):
            u_norm = -1.0 + 2.0 * (j / (across - 1))
            asym = 1.12 if u_norm > 0 else 0.88
            y = u_norm * half_w * asym
            # Subtle cupping toward cork center axis (-x locally) + natural feather arch
            cup_x = -0.0014 * (u_norm * u_norm) * (0.35 + 0.65 * math.sin(f * math.pi))
            vert = bm_v.verts.new((x_bow + cup_x + 0.00035, y, z))
            row.append((vert, j / (across - 1), f))
        v_grid.append(row)

    for i in range(stations):
        for j in range(across - 1):
            v00, u00, w00 = v_grid[i][j]
            v10, u10, w10 = v_grid[i][j + 1]
            v11, u11, w11 = v_grid[i + 1][j + 1]
            v01, u01, w01 = v_grid[i + 1][j]
            face = bm_v.faces.new((v00, v10, v11, v01))
            uvs = [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]
            for loop, uv in zip(face.loops, uvs):
                loop[uv_layer].uv = uv

    bmesh.ops.recalc_face_normals(bm_v, faces=bm_v.faces)

    vane_mesh = bpy.data.meshes.new("FeatherVaneMesh")
    bm_v.to_mesh(vane_mesh)
    bm_v.free()
    set_smooth(vane_mesh)
    vane_mesh.materials.append(mat_feather)

    return quill_mesh, vane_mesh


def build_woven_thread_ring(name: str, z_height: float, r_base: float, flare_deg: float, count: int, mat_thread, root):
    # Compute quill centerline radius at this world Z + slight quill bow
    dz = z_height - 0.0225
    flare_rad = math.radians(flare_deg)
    t_approx = max(0.0, min(1.0, dz / (0.066 * math.cos(flare_rad))))
    bow_radial = 0.0018 * (t_approx * t_approx) * math.cos(flare_rad)
    r_center = r_base + dz * math.tan(flare_rad) + bow_radial

    ring_pts = 96
    tube_segs = 8
    tube_r = 0.00068
    bm = bmesh.new()
    rings = []

    for i in range(ring_pts):
        ang = (i / ring_pts) * math.tau
        # Subtle woven ripple around the 16 feather stems
        weave = 0.00055 * math.sin(ang * count)
        rr = r_center + weave
        cx = rr * math.cos(ang)
        cy = rr * math.sin(ang)
        center = Vector((cx, cy, z_height))

        radial_dir = Vector((math.cos(ang), math.sin(ang), 0.0))
        z_dir = Vector((0.0, 0.0, 1.0))

        row = []
        for s in range(tube_segs):
            ta = (s / tube_segs) * math.tau
            pt = center + radial_dir * (tube_r * math.cos(ta)) + z_dir * (tube_r * math.sin(ta))
            row.append(bm.verts.new(pt))
        rings.append(row)

    for i in range(ring_pts):
        ni = (i + 1) % ring_pts
        for s in range(tube_segs):
            ns = (s + 1) % tube_segs
            bm.faces.new((
                rings[i][s],
                rings[ni][s],
                rings[ni][ns],
                rings[i][ns],
            ))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat_thread)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = root
    return obj


def render_preview(root):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Standard"

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.025, 0.075, 0.145, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    # Studio 3-point lighting matching web showcase warm tone
    def add_area(name, loc, target, energy, size, color):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        direction = Vector(target) - Vector(loc)
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lobj)

    center = Vector((0.0, 0.0, 0.044))
    add_area("KeyLight", (0.28, -0.32, 0.34), center, 3.8, 0.35, (1.0, 0.96, 0.90))
    add_area("WarmFill", (-0.34, -0.22, 0.10), center, 1.4, 0.4, (1.0, 0.86, 0.68))
    add_area("RimLight", (-0.18, 0.34, 0.28), center, 2.2, 0.3, (0.68, 0.88, 1.0))

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 55
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    cam.location = (0.16, -0.22, 0.088)
    cam_dir = center - cam.location
    cam.rotation_euler = cam_dir.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam

    scene.render.filepath = PREVIEW_OUT
    bpy.ops.render.render(write_still=True)


def main():
    os.makedirs(os.path.dirname(GLB_OUT), exist_ok=True)
    os.makedirs(SCRATCH_DIR, exist_ok=True)
    reset_scene()

    root = bpy.data.objects.new("ShuttlecockRoot", None)
    bpy.context.scene.collection.objects.link(root)

    mat_cork = make_pbr_material("CorkWhite", (0.95, 0.93, 0.89, 1.0), roughness=0.62, spec=0.35)
    mat_red = make_pbr_material("CollarCrimson", (0.76, 0.05, 0.08, 1.0), roughness=0.40, spec=0.45)
    mat_dark = make_pbr_material("CollarGraphite", (0.05, 0.06, 0.08, 1.0), roughness=0.72, spec=0.25)
    mat_quill = make_pbr_material("QuillIvory", (0.94, 0.93, 0.90, 1.0), roughness=0.55, spec=0.35)
    mat_thread = make_pbr_material("ThreadWhite", (0.97, 0.97, 0.96, 1.0), roughness=0.60, spec=0.30)

    tex_img = create_feather_texture()
    mat_feather = make_feather_material(tex_img)

    build_cork_and_collar(root, mat_cork, mat_red, mat_dark)
    quill_mesh, vane_mesh = build_feather_mesh_data(mat_quill, mat_feather)

    count = 16
    r_base = 0.0118
    z_base = 0.0225
    flare_deg = 19.5
    twist_deg = 13.0

    for i in range(count):
        theta = (i / count) * math.tau
        pivot = bpy.data.objects.new(f"FeatherPivot_{i:02d}", None)
        pivot.parent = root
        pivot.location = (r_base * math.cos(theta), r_base * math.sin(theta), z_base)
        pivot.rotation_euler = (
            Euler((0.0, 0.0, theta), "XYZ").to_matrix()
            @ Euler((0.0, math.radians(flare_deg), 0.0), "XYZ").to_matrix()
            @ Euler((0.0, 0.0, math.radians(twist_deg)), "XYZ").to_matrix()
        ).to_euler("XYZ")
        bpy.context.scene.collection.objects.link(pivot)

        q_obj = bpy.data.objects.new(f"Quill_{i:02d}", quill_mesh)
        q_obj.parent = pivot
        bpy.context.scene.collection.objects.link(q_obj)

        v_obj = bpy.data.objects.new(f"Vane_{i:02d}", vane_mesh)
        v_obj.parent = pivot
        bpy.context.scene.collection.objects.link(v_obj)

        sol = v_obj.modifiers.new(name="Solidify", type="SOLIDIFY")
        sol.thickness = 0.00062
        sol.offset = 0.0

        sub = v_obj.modifiers.new(name="Subsurf", type="SUBSURF")
        sub.levels = 1
        sub.render_levels = 1

    # Two snug woven stitching thread rings + base graphite stem anchor band
    build_woven_thread_ring("ThreadRingLower", 0.0305, r_base, flare_deg, count, mat_thread, root)
    build_woven_thread_ring("ThreadRingUpper", 0.0415, r_base, flare_deg, count, mat_thread, root)

    # Select only shuttlecock hierarchy & export clean GLB before adding studio preview camera/lights
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for child in root.children_recursive:
        child.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=GLB_OUT,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    render_preview(root)
    print(f"Exported GLB to {GLB_OUT} ({os.path.getsize(GLB_OUT)} bytes)")


if __name__ == "__main__":
    main()
