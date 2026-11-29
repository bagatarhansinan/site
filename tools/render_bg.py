"""5 saniyelik dönen tel-kafes simit, krem zemin. Çalıştır:
blender -b -P tools/render_bg.py -- <cikti.mp4>
"""
import math
import sys

import bpy

out = sys.argv[sys.argv.index("--") + 1]
FPS, SECS = 24, 5
N = FPS * SECS

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "BLENDER_EEVEE"
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
sc.render.fps = FPS
sc.frame_start, sc.frame_end = 1, N
sc.render.image_settings.media_type = "VIDEO"
sc.render.image_settings.file_format = "FFMPEG"
sc.render.ffmpeg.format = "MPEG4"
sc.render.ffmpeg.codec = "H264"
sc.render.ffmpeg.constant_rate_factor = "MEDIUM"
sc.render.filepath = out
sc.view_settings.view_transform = "Standard"  # AgX kremi griye çeker

cream = (0.98, 0.961, 0.925, 1)
ink = (0.54, 0.35, 0.24, 1)

world = bpy.data.worlds.new("w")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = cream
sc.world = world


def mat(color):
    m = bpy.data.materials.new("m")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = 1.0
    return m


# kafes: wireframe'li simit + içte krem dolgu (arka çizgileri gizler)
bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=0.4, major_segments=56, minor_segments=24)
tor = bpy.context.active_object
tor.data.materials.append(mat(ink))
wf = tor.modifiers.new("wf", "WIREFRAME")
wf.thickness = 0.012
bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=0.395, major_segments=56, minor_segments=24)
fill = bpy.context.active_object
fill.data.materials.append(mat(cream))
fill.parent = tor

# döngü: x ekseninde bir tam tur, z ekseninde yarım dönüş simetrisi bozulmasın diye tam tur
bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"  # sabit hız, döngü kusursuz
tor.rotation_euler = (math.radians(55), 0, 0)
tor.keyframe_insert("rotation_euler", frame=1)
tor.rotation_euler = (math.radians(55), 0, math.radians(360))
tor.keyframe_insert("rotation_euler", frame=N + 1)

bpy.ops.object.light_add(type="SUN", location=(3, -3, 5))
bpy.context.active_object.data.energy = 3
bpy.ops.object.camera_add(location=(0, -7.5, 0.8), rotation=(math.radians(84), 0, 0))
sc.camera = bpy.context.active_object

bpy.ops.render.render(animation=True)
