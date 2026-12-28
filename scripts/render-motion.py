"""Build the animated original runner, her stills and projected anchors.

blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/render-motion.py
Optional: append -- --work /tmp/stride to keep intermediate PNGs.
"""
import argparse
import json
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile

import bpy
import bmesh
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from relay_motion import create_body
from runner_kit import torso, draw_arm
from runner_footwear import draw_leg


rig = runpy.run_path(str(HERE / 'render-relay.py'))
studio, frame = rig['studio'], rig['frame']
PX = 62
BODY = (240, 320)


class Runner(rig['Sculpture']):
    """Joint model with flat ink and two-tone colour blocking."""
    torso = torso
    draw_arm = draw_arm
    draw_leg = draw_leg

    def __init__(self):
        super().__init__()
        self.skin, self.hair = 'F2B084', '39252A'
        self.top, self.shorts = 'FFF6EA', '1A4035'

    def build(self):
        obj = super().build()
        mesh = obj.data
        bm = bmesh.new()
        bm.from_mesh(mesh)
        source = bm.verts.layers.int.new('source')
        for v in bm.verts:
            v[source] = v.index
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.00001)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        for f in bm.faces:
            f.smooth = True
        for edge in bm.edges:
            edge.smooth = edge.calc_face_angle(0) < 1.12
        self.source = [v[source] for v in bm.verts]
        bm.verts.layers.int.remove(source)
        bm.to_mesh(mesh)
        bm.free()
        for mat in mesh.materials:
            cel_material(mat)
        return obj


def cel_material(mat):
    # Stepped diffuse bands. Keep skin shadows warm and the ink navy.
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    normal = nodes.new('ShaderNodeNewGeometry').outputs['Normal']
    dot = nodes.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    dot.inputs[1].default_value = Vector((-.43, -.66, .63)).normalized()
    links.new(normal, dot.inputs[0])
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'CONSTANT'
    colors = {
        'F2B084': ('CA785F','EFA576','FFD3AF','FFE6CE'),
        'FFF6EA': ('AF9893','DCCBC2','FFF8EE','FFFEFA'),
        '1A4035': ('10201D','17352A','21503F','347259'),
    }
    def shade(value):
        return tuple((int(value[i:i+2],16)/255)**2.2 for i in (0,2,4))
    base = mat.name.split('.')[0]
    if base in colors:
        values = list(map(shade, colors[base]))
    else:
        values = [tuple(c*f for c in shade(base)) for f in (.38,.68,1,1.15)]
    mat.diffuse_color = (*values[2], 1)
    curve = ramp.color_ramp.elements
    curve[1].position = .85
    curve.new(.015)
    curve.new(.27)
    for element, color in zip(curve,values):
        element.color = (*color, 1)
    emission = nodes.new('ShaderNodeEmission')
    out = nodes.new('ShaderNodeOutputMaterial')
    links.new(dot.outputs['Value'], ramp.inputs[0])
    links.new(ramp.outputs['Color'], emission.inputs[0])
    links.new(emission.outputs[0], out.inputs[0])


def stage(size, yaw=0, center=0):
    scene = studio(7)
    scene.cycles.use_denoising = False
    scene.render.resolution_percentage = 300
    scene.render.use_freestyle = True
    fs = bpy.context.view_layer.freestyle_settings
    lines = fs.linesets[0] if fs.linesets else fs.linesets.new('Ink')
    lines.select_crease = False
    lines.select_border = False
    lines.select_material_boundary = False
    lines.select_external_contour = True
    lines.select_silhouette = True
    lines.linestyle = bpy.data.linestyles.new('Chestnut ink')
    lines.linestyle.color = (.026,.011,.019)
    lines.linestyle.thickness = .82
    lines.linestyle.caps = 'ROUND'
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.image_settings.file_format = 'PNG'
    view = frame((0, 0, 0), 85, yaw=-yaw)
    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object
    scene.camera.matrix_world = view @ Matrix.Translation((0, center, 12))
    scene.camera.data.type = 'ORTHO'
    scene.camera.data.ortho_scale = max(size) / PX
    return scene, view.inverted()


def render(model, size, path, yaw=0, center=0):
    scene, view = stage(size, yaw, center)
    scene.render.filepath = str(path)
    model.build()
    bpy.ops.render.render(write_still=True)
    return view


def bodies(folder):
    poses = [(i/24, 0, 0) for i in range(24)]
    poses += [(0, i/10, 0) for i in range(1, 11)]
    poses += [(0, 1, i/6) for i in range(1, 7)]
    poses += [(0, 0, 0, i/9) for i in range(1, 9)]
    anchors = []
    for i, pose in enumerate(poses):
        model = create_body(Runner, *pose)
        view = render(model, BODY, folder / f'body-{i}.png', model.yaw, .23)
        x, y, _ = view @ model.head_center
        anchors.append([round(BODY[0]/2+x*PX, 1), round(BODY[1]/2+(.23-y)*PX, 1)])
    return anchors


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--work', type=Path)
    opts = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    with tempfile.TemporaryDirectory() as tmp:
        folder = opts.work or Path(tmp)
        folder.mkdir(parents=True, exist_ok=True)
        necks = bodies(folder)
        (folder / 'anchors.json').write_text(json.dumps(necks))
        subprocess.run(['node', str(HERE / 'pack-motion.mjs'), str(folder)], check=True)
