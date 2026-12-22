"""Builds the wax seal for jesscousin.com (About / Contact seam) and exports it.

Run (no Blender window needed):
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b -P design/3d/seal.py

Writes:
  public/models/seal.glb     - loaded by src/components/WaxSeal3D.tsx; holds
                               Wax (stamped), Blob (before stamping) and the
                               hand stamp (StamperMetal, StamperWood)
  design/3d/seal.blend       - open in Blender to tweak by hand
  design/3d/seal-preview.png

The seal faces -Y in Blender (+Z towards the web camera after export). Its
pressed face is a flat circle of radius FACE_R; the site presses the JC mark
and ring words into it with a bump map drawn from the real font and mark.
UVs are planar over a square of side 2 * UV_HALF centred on the seal, so the
site's bump map lines up: u = x / (2 * UV_HALF) + 0.5, v = z / (2 * UV_HALF) + 0.5.
"""
import math
import os

import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))

UV_HALF = 1.1      # UV square half-size (covers the whole seal)
FACE_R = 0.80      # flat pressed face
FACE_H = 0.085     # face height above the paper
LIP_R = 0.865      # top of the squeezed-out lip
LIP_H = 0.13
SEGS = 128         # around
FACE_RINGS = 8
OUTER_RINGS = 14

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def edge_radius(a):
    """Hand-poured edge: a few out-of-step wobbles."""
    return (1.0 + 0.035 * math.sin(3 * a + 0.4) + 0.026 * math.sin(5 * a + 1.3)
            + 0.018 * math.sin(8 * a + 2.1) + 0.010 * math.sin(13 * a + 0.7))


def lip_height(a):
    return LIP_H * (1 + 0.08 * math.sin(4 * a + 0.9) + 0.05 * math.sin(7 * a + 2.4))


def height(r, a):
    """Wax height at radius r, angle a."""
    if r <= FACE_R:
        return FACE_H
    lh = lip_height(a)
    if r <= LIP_R:  # face rises into the lip (smoothstep)
        t = (r - FACE_R) / (LIP_R - FACE_R)
        t = t * t * (3 - 2 * t)
        return FACE_H + (lh - FACE_H) * t
    re = edge_radius(a)  # lip rolls over to the paper (quarter ellipse)
    t = min(1.0, (r - LIP_R) / (re - LIP_R))
    return lh * math.sqrt(max(0.0, 1 - t * t))


bm = bmesh.new()
uv_layer = bm.loops.layers.uv.new("UVMap")


def vert(r, a, h):
    return bm.verts.new((r * math.cos(a), -h, r * math.sin(a)))


angles = [2 * math.pi * i / SEGS for i in range(SEGS)]
centre = bm.verts.new((0, -FACE_H, 0))
rings = []
for k in range(1, FACE_RINGS + 1):
    r = FACE_R * k / FACE_RINGS
    rings.append([vert(r, a, FACE_H) for a in angles])
for k in range(1, OUTER_RINGS + 1):
    s = k / OUTER_RINGS
    row = []
    for a in angles:
        re = edge_radius(a)
        # Pack rings towards the lip and the rolled edge where curvature is.
        r = FACE_R + (re - FACE_R) * (1 - (1 - s) ** 1.6)
        row.append(vert(r, a, height(r, a)))
    rings.append(row)
# Back: the outermost ring is on the paper (h = 0); close it with a flat base.
back = bm.verts.new((0, 0, 0))

faces = []
for i in range(SEGS):
    j = (i + 1) % SEGS
    faces.append(bm.faces.new((centre, rings[0][j], rings[0][i])))
for ring_a, ring_b in zip(rings, rings[1:]):
    for i in range(SEGS):
        j = (i + 1) % SEGS
        faces.append(bm.faces.new((ring_a[i], ring_a[j], ring_b[j], ring_b[i])))
last = rings[-1]
for i in range(SEGS):
    j = (i + 1) % SEGS
    bm.faces.new((back, last[i], last[j]))

bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
for f in bm.faces:
    f.smooth = True
    for loop in f.loops:
        co = loop.vert.co
        loop[uv_layer].uv = (co.x / (2 * UV_HALF) + 0.5, co.z / (2 * UV_HALF) + 0.5)
for e in bm.edges:
    if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(50):
        e.smooth = False

me = bpy.data.meshes.new("Wax")
bm.to_mesh(me)
bm.free()
wax = bpy.data.objects.new("Wax", me)
scene.collection.objects.link(wax)

m = bpy.data.materials.new("Oxblood Wax")
m.use_nodes = True
p = m.node_tree.nodes["Principled BSDF"]
p.inputs["Base Color"].default_value = (0.20, 0.018, 0.03, 1)
p.inputs["Roughness"].default_value = 0.32
if "Coat Weight" in p.inputs:
    p.inputs["Coat Weight"].default_value = 0.6
    p.inputs["Coat Roughness"].default_value = 0.15
me.materials.append(m)


# ------------------------------------------------ soft wax before stamping
def lathe(name, profile, segs, mat, radius=None):
    """Surface of revolution facing -Y. profile: (r, h) pairs, centre to end.
    radius(a) optionally scales r around the circle (for the hand-poured edge)."""
    b = bmesh.new()
    rows = []
    for r, h in profile:
        if r == 0:
            rows.append([b.verts.new((0, -h, 0))])
            continue
        row = []
        for i in range(segs):
            a = 2 * math.pi * i / segs
            rr = r * (radius(a) if radius else 1)
            row.append(b.verts.new((rr * math.cos(a), -h, rr * math.sin(a))))
        rows.append(row)
    for ra, rb in zip(rows, rows[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            quad = [ra[i % len(ra)], ra[j % len(ra)], rb[j % len(rb)], rb[i % len(rb)]]
            b.faces.new(list(dict.fromkeys(quad)))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    for f in b.faces:
        f.smooth = True
    for e in b.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(40):
            e.smooth = False
    mesh = bpy.data.meshes.new(name)
    b.to_mesh(mesh)
    b.free()
    mesh.materials.append(mat)
    ob = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(ob)
    return ob


BLOB_H = 0.2
blob_profile = [(0, 0)] + [
    (math.sin(t * math.pi / 2), BLOB_H * math.cos(t * math.pi / 2) ** 0.8)
    for t in [1 - k / 12 for k in range(12)]
] + [(0, BLOB_H)]
blob = lathe("Blob", blob_profile, 96, m, edge_radius)

# ------------------------------------------------------- the hand stamp
def simple_mat(name, colour, metallic, roughness):
    mt = bpy.data.materials.new(name)
    mt.use_nodes = True
    n = mt.node_tree.nodes["Principled BSDF"]
    n.inputs["Base Color"].default_value = (*colour, 1)
    n.inputs["Metallic"].default_value = metallic
    n.inputs["Roughness"].default_value = roughness
    return mt


def smooth_profile(pts, steps=6):
    """Catmull-Rom through (r, h) points, for the turned wooden handle."""
    out = []
    ext = [pts[0]] + pts + [pts[-1]]
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1:i + 3]
        for k in range(steps):
            t = k / steps
            out.append(tuple(
                max(0.001, 0.5 * (2 * b1 + (c - a) * t + (2 * a - 5 * b1 + 4 * c - d) * t * t
                                  + (3 * b1 - a - 3 * c + d) * t ** 3))
                for a, b1, c, d in zip(p0, p1, p2, p3)))
    return out + [pts[-1]]


# Head sits just inside the seal's lip; h = 0 is the stamping face.
metal = lathe("StamperMetal", [
    (0, 0), (0.77, 0), (0.80, 0.03), (0.80, 0.22), (0.77, 0.26), (0.55, 0.32), (0.36, 0.42),
    (0.28, 0.54), (0.28, 0.60), (0.34, 0.63), (0.34, 0.71), (0.28, 0.74), (0, 0.74),
], 72, simple_mat("Champagne", (0.78, 0.62, 0.50), 1.0, 0.26))
wood = lathe("StamperWood", smooth_profile([
    (0.25, 0.74), (0.31, 0.95), (0.42, 1.35), (0.43, 1.65), (0.34, 1.95), (0.25, 2.12),
    (0.33, 2.28), (0.37, 2.45), (0.30, 2.62), (0.14, 2.70),
]) + [(0, 2.715)], 48, simple_mat("Oxblood Lacquer", (0.10, 0.012, 0.022), 0.0, 0.25))

os.makedirs(os.path.join(ROOT, "public", "models"), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(ROOT, "public", "models", "seal.glb"),
    export_format="GLB",
    export_yup=True,
    export_texcoords=True,
    export_normals=True,
)

# ---------------------------------------------------------------- preview
blob.hide_render = blob.hide_viewport = True
for ob in (metal, wood):  # shown lifted off and leaning in the .blend / preview
    ob.location = (0.75, -0.75, 0.75)
    ob.rotation_euler = (math.radians(-38), 0, math.radians(18))
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.85, 0.78, 0.7, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.5


def area_light(name, loc, energy, size=2.0):
    ld = bpy.data.lights.new(name, "AREA")
    ld.energy, ld.size = energy, size
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    scene.collection.objects.link(ob)
    ob.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


area_light("Key", (-2.0, -3.0, 2.5), 300)
area_light("Rim", (2.5, -1.0, 1.5), 200)
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 42
cam = bpy.data.objects.new("Cam", cam_data)
scene.collection.objects.link(cam)
cam.location = (0.6, -5.5, 2.2)
cam.rotation_euler = (Vector((0, 0, 0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam
scene.render.engine = "CYCLES"
scene.cycles.samples = 48
scene.cycles.device = "CPU"
scene.render.resolution_x, scene.render.resolution_y = 600, 600
scene.render.filepath = os.path.join(HERE, "seal-preview.png")
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "seal.blend"))
print("SEAL_DONE")
