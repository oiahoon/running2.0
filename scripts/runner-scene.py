"""Build a self-contained editable 24-pose cycle and a rendered preview.

blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/runner-scene.py
"""
import runpy
from math import cos, tau
from pathlib import Path
import bpy
from mathutils import Matrix

HERE = Path(__file__).resolve().parent
motion = runpy.run_path(str(HERE / 'render-motion.py'))
from runner_portrait import draw_head, draw_tail

OUT = HERE.parent / 'output' / 'sora-cel'
OUT.mkdir(parents=True, exist_ok=True)


def pose(i):
    phase = i / 24
    model = motion['create_body'](motion['Runner'], phase, 0, 0)
    h = motion['frame'](model.head_center, -5, 1.2*cos(2*tau*phase), -7)
    h = h @ Matrix.Diagonal((.62,.66,.65,1))
    draw_head(model,h,'run')
    draw_tail(model,h,.7+.3*cos(2*tau*(phase-.17)))
    return model


scene, _ = motion['stage']((240,320),42,.23)
scene.view_layers[0].freestyle_settings.linesets[0].linestyle.thickness = .5
scene.frame_start, scene.frame_end = 1, 24
scene.render.fps = 34
scene.render.fps_base = 1
scene.render.use_file_extension = True
scene.render.filepath = '//renders/stride-'
scene.render.resolution_percentage = 300
scene.render.film_transparent = True
scene.camera.name = 'Sora | Three-quarter'
model = pose(0)
runner = model.build()
runner.name = 'Sora | Endurance stride'
runner.data.name = 'Ink and cel panels'
runner.shape_key_add(name='Contact')
for i in range(1,24):
    sample = pose(i)
    assert len(sample.vertices) == len(model.vertices)
    key = runner.shape_key_add(name=f'Stride {i+1:02}', from_mix=False)
    for point, index in zip(key.data, model.source):
        point.co = sample.vertices[index]
    for frame, value in ((i,0), (i+1,1), (i+2,0)):
        key.value = value
        key.keyframe_insert(data_path='value',frame=frame)
reference = bpy.data.images.load(str(HERE.parent / 'docs/design/runner/sora-turnaround.png'))
reference.pack()
reference.use_fake_user = True
bpy.ops.object.select_all(action='DESELECT')
runner.select_set(True)
bpy.context.view_layer.objects.active = runner
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        space = area.spaces.active
        space.region_3d.view_perspective = 'CAMERA'
        space.overlay.show_overlays = False
        space.shading.light = 'FLAT'
        space.shading.color_type = 'MATERIAL'
        space.shading.show_object_outline = False
scene.frame_set(10)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'Sora.blend'), compress=True)
scene.render.filepath = str(OUT / 'Sora.png')
bpy.ops.render.render(write_still=True)
