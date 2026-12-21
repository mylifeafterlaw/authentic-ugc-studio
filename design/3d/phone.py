"""Builds the hero phone for jesscousin.com and exports it for the web.

Run (no Blender window needed):
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b -P design/3d/phone.py

Writes:
  public/models/phone.glb   - loaded by src/components/Phone3D.tsx
  design/3d/phone.blend      - open in Blender to tweak by hand
  design/3d/phone-preview.png

Units: the screen is exactly 0.9 x 1.9 (the 9:19 video card on the site).
The site lays the live HTML video over the screen area, so there is no
screen mesh, just the black glass bezel around it. Front faces -Y in Blender,
which the glTF exporter turns into +Z (towards the web camera).
"""
import math
import os

import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))

SCREEN_W, SCREEN_H = 0.9, 1.9
GLASS_W, GLASS_H, GLASS_R = 0.93, 1.93, 0.122
BODY_W, BODY_H, BODY_R = 0.95, 1.95, 0.132
DEPTH = 0.085

# ---------------------------------------------------------------- scene reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------------------------------------------------------------- materials
def mat(name, color, metallic=0.0, rough=0.5, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1.0)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = rough
    if coat and "Coat Weight" in p.inputs:
        p.inputs["Coat Weight"].default_value = coat
    return m


M_FRAME = mat("Champagne Metal", (0.78, 0.62, 0.50), metallic=1.0, rough=0.26)
M_GLASS = mat("Black Glass", (0.006, 0.005, 0.006), rough=0.05, coat=1.0)
M_BACK = mat("Frosted Back", (0.80, 0.66, 0.56), rough=0.45)
M_LENS = mat("Lens", (0.004, 0.004, 0.006), rough=0.03, coat=1.0)


# ---------------------------------------------------------------- geometry helpers
def rrect(w, h, r, seg=10):
    """Rounded-rectangle outline in the XZ plane, counter-clockwise from the front."""
    pts = []
    corners = [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90),
               (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]
    for cx, cz, start in corners:
        for i in range(seg + 1):
            a = math.radians(start + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def finish(bm, name, material, sharp_deg=35):
    """Smooth shading with sharp edges past sharp_deg, then make the object."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    limit = math.radians(sharp_deg)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > limit:
            e.smooth = False
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


def slab(name, w, h, r, y0, y1, material, bevel=0.0, x=0.0, z=0.0, seg=10):
    """Rounded-rect slab from y0 to y1, caps optionally bevelled."""
    bm = bmesh.new()
    verts = [bm.verts.new((x + px, y0, z + pz)) for px, pz in rrect(w, h, r, seg)]
    face = bm.faces.new(verts)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    moved = [g for g in ext["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=moved, vec=Vector((0, y1 - y0, 0)))
    if bevel:
        bm.edges.ensure_lookup_table()
        rims = [e for e in bm.edges
                if abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-6]
        bmesh.ops.bevel(bm, geom=rims, offset=bevel, segments=4,
                        profile=0.5, affect="EDGES")
    return finish(bm, name, material)


def cylinder(name, radius, y0, y1, x, z, material, segs=32):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=radius,
                          radius2=radius, depth=abs(y1 - y0))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0),
                     matrix=__import__("mathutils").Matrix.Rotation(math.radians(90), 3, "X"))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((x, (y0 + y1) / 2, z)))
    return finish(bm, name, material, sharp_deg=50)


# ---------------------------------------------------------------- the phone
half = DEPTH / 2
slab("Frame", BODY_W, BODY_H, BODY_R, -half + 0.001, half - 0.001, M_FRAME, bevel=0.012)
slab("FrontGlass", GLASS_W, GLASS_H, GLASS_R, -half - 0.0015, -half + 0.004, M_GLASS, bevel=0.002)
slab("BackGlass", GLASS_W, GLASS_H, GLASS_R, half - 0.004, half + 0.0015, M_BACK, bevel=0.002)

# Camera island on the back (top corner as seen from behind) with three lenses.
bump_x, bump_z = 0.22, 0.70
slab("CameraBump", 0.40, 0.40, 0.11, half + 0.001, half + 0.014, M_BACK,
     bevel=0.005, x=bump_x, z=bump_z)
for i, (lx, lz) in enumerate([(-0.085, 0.085), (-0.085, -0.085), (0.085, 0.0)]):
    cylinder(f"LensRing{i}", 0.068, half + 0.010, half + 0.026, bump_x + lx, bump_z + lz, M_FRAME)
    cylinder(f"Lens{i}", 0.052, half + 0.012, half + 0.029, bump_x + lx, bump_z + lz, M_LENS)

# Side buttons: action + two volume on the left, power on the right.
side = BODY_W / 2
for name, sx, cz, length in [("Action", -1, 0.58, 0.09), ("VolUp", -1, 0.42, 0.16),
                             ("VolDown", -1, 0.22, 0.16), ("Power", 1, 0.38, 0.24)]:
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((0.016, 0.03, length)), verts=bm.verts)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.006, segments=3, affect="EDGES")
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((sx * (side + 0.002), 0, cz)))
    finish(bm, name, M_FRAME)

# ---------------------------------------------------------------- export
os.makedirs(os.path.join(ROOT, "public", "models"), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(ROOT, "public", "models", "phone.glb"),
    export_format="GLB",
    export_apply=True,
    export_yup=True,
)

# ---------------------------------------------------------------- preview render
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.11, 0.012, 0.02, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6


def area_light(name, loc, energy, color, size=2.0):
    ld = bpy.data.lights.new(name, "AREA")
    ld.energy, ld.color, ld.size = energy, color, size
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    scene.collection.objects.link(ob)
    ob.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


area_light("Key", (-2.5, -3.0, 2.0), 400, (1.0, 0.92, 0.85))
area_light("Rim", (2.5, 1.5, 1.5), 300, (0.95, 0.72, 0.71))
area_light("Fill", (2.0, -3.0, -1.0), 120, (1.0, 0.95, 0.9))

cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 70
cam = bpy.data.objects.new("Cam", cam_data)
scene.collection.objects.link(cam)
cam.location = (2.2, -5.2, 0.8)
cam.rotation_euler = (Vector((0, 0, 0.0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam

scene.render.engine = "CYCLES"
scene.cycles.samples = 48
scene.cycles.device = "CPU"
scene.render.resolution_x, scene.render.resolution_y = 600, 800
scene.render.filepath = os.path.join(HERE, "phone-preview.png")
bpy.ops.render.render(write_still=True)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "phone.blend"))
print("PHONE_DONE")
