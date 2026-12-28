"""Build the original Relay cast in Blender 5 and render transparent WebP cutouts.

    blender -b -t 4 --factory-startup -P scripts/render-relay.py

For a draft, append e.g. -- --runner sora --pose reply --percent 50 --output /tmp/relay.
Coordinates in the model's local frame are lateral, back, up. Each limb
starts at a joint, so the jersey, watch, shoes and hair can follow the pose.
"""
import argparse
from math import cos, radians, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector as V


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'apps/web/public/assets/runners/relay'
# Skin, hair, jersey, shorts, accent, footwear. None are team colours or logos.
CAST = {
    'sora': ('FFBE8E', '312231', '009D9E', '112949', 'FFF5CD', 'FF593B'),
    'ume':  ('F4AB7C', '442128', 'F44359', '282042', 'FFDF92', 'FF4B57'),
    'nagi': ('DE895B', '1B2136', '284AED', '102541', 'C3F45A', 'C3F45A'),
    'mugi': ('F5B980', '59302A', 'FFA915', '1A3852', 'FCF5D8', '03A891'),
    'rin':  ('FFBF99', '2B1D35', '9657EC', '372045', '52E8D5', 'A060FF'),
}
WHITE, INK = 'FFF8EE', '17152A'
I = Matrix.Identity(4)
POSES = ('run', 'cheer', 'reply')
# Upper arm, forearm and palm angles from the cheer pose, mirrored by side.
REPLIES = {
    'sora': (0, 23, 38),    # open wave
    'ume': (21, -29, 0),    # pump both fists
    'nagi': (0, 31, 0),     # release the visor
    'mugi': (7, 26, 29),    # stretch out
    'rin': (0, -18, -19),   # V sign and wink
}


def frame(xyz, pitch=0, roll=0, yaw=0):
    def rotate(angle, axis):
        return Matrix.Rotation(radians(angle), 4, axis)
    return Matrix.Translation(xyz) @ rotate(yaw, 'Z') @ rotate(roll, 'Y') @ rotate(pitch, 'X')


def ring(space, rx, ry, n):
    return [space @ V((rx*sin(tau*i/n), -ry*cos(tau*i/n), 0)) for i in range(n)]


class Sculpture:
    """Collect the faceted surfaces into a single mesh per pose."""
    def __init__(self):
        self.vertices, self.faces, self.paint = [], [], []

    def face(self, points, color):
        start = len(self.vertices)
        self.vertices.extend(points)
        self.faces.append(tuple(range(start, len(self.vertices))))
        self.paint.append(color)

    def shell(self, rings, color):
        self.face(rings[0][::-1], color)
        for j, (a, b) in enumerate(zip(rings, rings[1:])):
            for i in range(len(a)):
                p, q, r, s = a[i-1], a[i], b[i], b[i-1]
                if (i+j) % 2:
                    p, q, r, s = q, r, s, p
                self.face((p, q, r), color)
                self.face((r, s, p), color)
        self.face(rings[-1], color)

    def stack(self, space, color, levels, n=10):
        # Each horizontal slice has height, width, depth and a fore/aft offset.
        self.shell([ring(space @ frame((0, y, z)), x, d, n) for z, x, d, y in levels], color)

    def ball(self, space, color, center, size, n=8):
        x, y, z = size
        self.stack(space @ frame(center), color, [
            (z*sin(a), x*cos(a), y*cos(a), 0) for a in (-1.42, -.8, -.28, .28, .8, 1.42)
        ], n)

    def tube(self, space, color, points, radii, n=8):
        points = [space @ V(p) for p in points]
        axis = (points[-1]-points[0]).normalized()
        right = V((1, 0, 0)) if abs(axis.x) < .83 else V((0, 1, 0))
        rings = []
        for i, (point, radius) in enumerate(zip(points, radii)):
            up = (points[min(len(points)-1, i+1)] - points[max(0, i-1)]).normalized()
            back = up.cross(right).normalized()
            right = back.cross(up).normalized()
            basis = Matrix((right, back, up)).transposed().to_4x4()
            rings.append(ring(Matrix.Translation(point) @ basis, radius, radius, n))
        self.shell(rings, color)

    def limb(self, color, start, end, profile):
        self.tube(I, color, [start.lerp(end, t) for t, _ in profile], [r for _, r in profile])

    def build(self):
        mesh = bpy.data.meshes.new('Relay')
        mesh.from_pydata(self.vertices, [], self.faces)
        colors = list(dict.fromkeys(self.paint))
        for color in colors:
            mat = bpy.data.materials.new(color)
            rgb = [(int(color[i:i+2], 16)/255)**2.2 for i in (0, 2, 4)]
            shader = mat.node_tree.nodes.get('Principled BSDF')
            shader.inputs['Base Color'].default_value = (*rgb, 1)
            shader.inputs['Roughness'].default_value = .83
            shader.inputs['Specular IOR Level'].default_value = .15
            mesh.materials.append(mat)
        for face, color in zip(mesh.polygons, self.paint):
            face.material_index = colors.index(color)
        obj = bpy.data.objects.new('Relay', mesh)
        bpy.context.collection.objects.link(obj)
        return obj


class Athlete(Sculpture):
    def __init__(self, runner, pose):
        super().__init__()
        self.skin, self.hair, self.top, self.shorts, self.trim, self.shoe = CAST[runner]
        self.name, self.cheer, self.reply = runner, pose != 'run', pose == 'reply'
        self.k = list(CAST).index(runner)

    def face_details(self, h):
        self.stack(h, self.skin, [
            (-.55, .11, .123, -.18), (-.47, .26, .275, -.11), (-.357, .38, .38, -.065),
            (-.27, .44, .435, -.037), (-.08, .49, .49, 0),
            (.19, .50, .49, 0), (.39, .44, .41, .03), (.54, .27, .29, .02)
        ], 14)
        for s in (-1, 1):
            self.ball(h, self.skin, (.479*s, -.055, -.162), (.092, .072, .122))
            self.ball(h, 'D46F57', (.506*s, -.10, -.166), (.044, .042, .064))
            self.ball(h, self.trim, (.522*s, -.115, -.245), (.034, .034, .034))
            eye = h @ frame((.19*s, -.45, -.096), yaw=23*s)
            wink = self.reply and self.name == 'rin' and s < 0
            if wink or (self.cheer and self.name in ('ume', 'mugi')):
                self.tube(eye, INK, [(-.067, -.009, -.013), (-.024, -.014, .022),
                                     (.024, -.013, .022), (.067, -.009, -.013)], [.009, .016, .016, .009])
            else:
                self.ball(eye, '21152B', (0, -.006, 0), (.049, .029, .076))
                self.ball(eye, WHITE, (-.015, -.03, .025), (.015, .009, .017))
                self.tube(eye, INK, [(0, -.008, .046), (.038*s, -.01, .041),
                                     (.066*s, -.011, .054)], [.018, .014, .003])
            self.tube(eye, self.hair, [(-s*.067, -.005, .148), (.012*s, -.008, .17),
                                       (.081*s, -.004, .153)], [.011, .018, .003])
            self.ball(h @ frame((.259*s, -.389, -.211), yaw=37*s),
                      'F4836E', (0, 0, 0), (.064, .015, .028))
        self.ball(h, 'E9855B', (0, -.48, -.202), (.036, .043, .032), 5)
        mouth = h @ frame((0, -.458, -.324), 19)
        if self.cheer or self.name in ('sora', 'rin'):
            self.stack(mouth, '891F32', [(-.066, .023, .009, -.003), (-.049, .058, .016, 0),
                                         (.01, .103, .015, -.002)], 8)
            self.ball(mouth, WHITE, (0, -.014, .002), (.09, .009, .015))
        else:
            self.tube(mouth, '882D34', [(-.085, -.004, .012), (-.022, -.007, -.012),
                                        (.022, -.007, -.012), (.085, -.004, .012)],
                      [.004, .012, .012, .004])

    def hairstyle(self, h):
        hair, style = self.hair, self.name
        # The hairline falls from the fringe to the nape. Vary the silhouette
        # above and behind this shared scalp rather than recolouring one mesh.
        profile = []
        for z, rx, ry in ((0, .514, .531), (.35, .555, .557), (.47, .462, .483),
                          (.59, .302, .309), (.64, .11, .119)):
            row = []
            for i in range(16):
                a = tau*i/16
                fall = (1-cos(a))*.5
                level = .273 - min(fall*1.02, .73) if not z else z - fall*max(0, .55-z)*1.7
                row.append(h @ V((rx*sin(a), .04-ry*cos(a), level)))
            profile.append(row)
        self.shell(profile, hair)
        for s in (-1, 1):
            if style == 'nagi':
                self.tube(h, hair, [(.441*s, -.21, .171), (.454*s, -.18, -.171)], [.072, .01])
                continue
            self.tube(h, hair, [(s*.1, -.315, .461), (.319*s, -.377, .325),
                                (.435*s, -.272, .12), (.445*s, -.205, -.189)],
                      [.107, .108, .087, .006])
        if style in ('ume', 'rin', 'mugi'):
            for i in range(-2, 3):
                x = i*.124
                self.tube(h, hair, [(x, -.307, .453), (x-.032, -.452+x*x, .261),
                                    (x-.071, -.489+x*x, .087+abs(x)*.15)],
                          [.084, .091, .004])
        if style == 'sora':
            h = h @ frame((0, .4, .3)) @ frame((0, 0, 0), -12, yaw=31 if self.cheer else 0) @ frame((0, -.4, -.3))
            self.tube(h, hair, [(0, .383, .33), (-.058, .678, .441), (-.156, .946, .307),
                                (-.23, 1.235, .056), (-.18, 1.464, .032)],
                      [.112, .204, .185, .128, .008])
            self.tube(h, hair, [(0, .534, .344), (-.02, .971, .242), (.102, 1.332, .214)],
                      [.076, .174, .002])
            self.tube(h, self.shoe, [(0, .476, .332), (-.035, .586, .387)], [.203, .214])
            for i in (-1, 1):
                self.tube(h, self.trim, [(-.13, .54, .351), (-.24, .779, .147*i+.25),
                                         (-.278, .948, .214*i+.28)], [.05, .036, .003])
        elif style == 'ume':
            for i in range(-3, 4):
                a = .43*i
                x, y = .46*sin(a), .474*cos(a)
                self.tube(h, hair, [(x, y, .17), (x, y+.12, -.214), (x, y+.233, -.425)],
                          [.105, .147, .062])
            self.stack(h, self.top, [(.211, .566, .572, .039), (.297, .559, .576, .04)], 16)
        elif style == 'nagi':
            self.stack(h, self.top, [(.15, .575, .589, .038), (.323, .589, .593, .044),
                                     (.554, .439, .456, .04), (.651, .259, .264, .04),
                                     (.68, .091, .10, .04)], 14)
            self.stack(h, self.trim, [(.161, .583, .604, .034), (.201, .585, .604, .042)], 14)
            self.ball(h @ frame((0, -.481, .172), -3), self.trim, (0, 0, 0), (.544, .421, .044), 14)
            self.ball(h, self.trim, (0, .04, .688), (.052, .049, .032))
            self.tube(h, hair, [(0, .41, .009), (0, .632, -.18), (.13, .953, -.27)], [.1, .174, .012])
        elif style == 'mugi':
            self.ball(h, self.shoe, (0, .317, .53), (.271, .241, .122))
            self.ball(h, hair, (0, .423, .675), (.31, .287, .242), 10)
            self.stack(h, self.top, [(.185, .568, .571, .036), (.267, .562, .574, .038)], 16)
        else:
            for s in (-1, 1):
                for i in range(5):
                    r = .125-.009*i
                    self.ball(h, hair, (s*(.386+.038*(i % 2)), .303+i*.135, -.216-i*.097), (r, r*1.31, r))
                self.ball(h, self.trim, (s*.415, .94, -.669), (.078, .076, .087))
                self.tube(h, hair, [(s*.424, .97, -.697), (s*.433, 1.13, -.764)], [.089, .004])

    def torso(self, b):
        self.stack(b, self.skin, [(1, .27, .195, 0), (1.195, .346, .211, 0),
                                  (1.31, .16, .154, 0), (1.61, .132, .13, -.068)])
        self.stack(b, self.top, [(.069, .401, .273, 0), (.3, .317, .238, .024),
                                 (.602, .325, .235, 0), (.918, .398, .304, -.036),
                                 (1.153, .409, .251, 0), (1.243, .317, .222, 0),
                                 (1.304, .179, .163, 0)], 12)
        self.stack(b, self.trim, [(1.271, .256, .201, 0), (1.321, .174, .168, 0)])
        self.stack(b, self.trim, [(.112, .397, .27, .006), (.162, .382, .261, .008)], 12)
        for s in (-1, 1):
            self.tube(b, self.trim, [(.39*s, -.04, .108), (.313*s, -.04, .444),
                                      (.374*s, -.062, .892)], [.024, .028, .014])
        # Ekiden tasuki and its tied ends.
        if self.name in ('sora', 'rin'):
            self.tube(b, self.trim, [(.342, 0, 1.219), (.291, -.213, 1.155),
                                     (0, -.324, .891), (-.245, -.175, .63), (-.349, 0, .494)],
                      [.084, .084, .08, .074, .074])
            for i in (0, 1):
                self.tube(b, self.trim, [(-.318, .016, .551), (-.399, .325, .505-.128*i),
                                          (-.427, .834-.161*i, .581-.279*i)], [.061, .061, .018])
        else:
            self.stack(b, self.trim, [(.765, .386, .294, -.04), (.88, .408, .309, -.034)], 12)
        self.stack(I, self.shorts, [(-.278, .34, .215, .024), (-.083, .439, .286, .034),
                                    (.138, .361, .243, 0)], 12)

    def leg(self, s):
        phase = -s if self.name in ('ume', 'nagi') else s
        hip = V((s*.198, .056*phase if not self.cheer else 0, -.046))
        if not self.cheer:
            if phase < 0:
                thigh = (46, 51, 66, 42, 63)[self.k]
                calf = (18, 22, -14, 32, 2)[self.k]
                toe = (-9, -7, 19, -11, 13)[self.k]
            else:
                thigh = (-37, -43, -46, -29, -39)[self.k]
                calf = (-99, -83, -68, -91, -112)[self.k]
                toe = (78, 72, 68, 87, 74)[self.k]
            knee = hip + V((s*.01, -.99*sin(radians(thigh)), -.99*cos(radians(thigh))))
            ankle = knee + V((s*-.06, -.98*sin(radians(calf)), -.98*cos(radians(calf))))
        else:
            knee, ankle, toe = V((s*.304, 0, -1.031)), V((s*.461, 0, -1.994)), 0
            if s > 0 and self.name in ('sora', 'ume'):
                knee, ankle, toe = V((.402, -.244, -.985)), V((.549, .674, -1.293)), 53
            elif s < 0 and self.name == 'rin':
                knee, ankle, toe = V((-.566, .124, -.963)), V((-.845, .462, -1.843)), 23
        material = self.shorts if self.name == 'nagi' else self.skin
        self.limb(material, hip, knee, [(0, .176), (.38, .206), (.778, .144), (.984, .121)])
        self.ball(I, material, knee, (.122, .127, .129))
        self.limb(material, knee, ankle, [(0, .111), (.284, .135), (.77, .077), (1, .075)])
        hem = .62 if self.name in ('mugi', 'rin') else .4
        self.limb(self.shorts, hip, knee, [(-.056, .202), (.21, .239), (hem, .22)])
        self.limb(self.top, hip, knee, [(hem-.047, .228), (hem, .225)])
        sock = .62 if self.name in ('nagi', 'sora') else .795
        self.limb(WHITE, knee, ankle, [(sock, .116), (.948, .089), (1.065, .094)])
        self.limb(self.shoe, knee, ankle, [(sock, .119), (sock+.048, .115)])
        f = frame(ankle, toe, yaw=s*(18 if self.cheer else 4))
        # Upturned toe, contrasting midsole and two short laces.
        self.stack(f, self.shorts, [(-.179, .131, .29, -.153), (-.151, .14, .317, -.153)])
        self.stack(f, WHITE, [(-.153, .143, .317, -.153), (-.08, .146, .325, -.157),
                              (-.036, .139, .293, -.167)])
        self.stack(f, self.shoe, [(-.077, .144, .319, -.163), (.014, .133, .277, -.136),
                                  (.098, .118, .146, -.024)])
        for i in (0, 1):
            self.tube(f, WHITE, [(-.073, -.247+i*.058, .031+i*.032),
                                 (.073, -.247+i*.058, .031+i*.032)], [.017, .017])

    def gesture(self, s):
        # Elbow and wrist positions relative to the shoulder.
        if not self.cheer:
            if self.name in ('ume', 'nagi'):
                if s < 0:
                    return ((-.173, -.264, -.55), (-.103, -.771, -.18), 'fist')
                return ((.066, .59, -.321), (.096, .441, -.941), 'fist')
            if s < 0:
                return ((-.144, .561, -.27), (-.246, .356, -.896), 'fist')
            lift = (.044, -.134, .092, -.06, -.123)[self.k]
            return ((.144, -.303, -.541), (.117, -.824, -.278+lift), 'fist')
        if self.name == 'ume':
            return ((s*.46, -.034, .479), (s*.67, -.06, 1.06), 'fist')
        if self.name == 'mugi':
            return ((s*.39, -.03, .54), (s*.392, -.114, 1.174), 'reach')
        if s > 0:
            return ((.344, .07, -.547), (.004, -.176, -1.067), 'fist')
        if self.name == 'nagi':
            return ((-.489, -.303, .374), (-.225, -.645, .866), 'fist')
        return ((-.543, -.146, -.268), (-.713, -.288, .309),
                'peace' if self.name == 'rin' else 'wave')

    def arm(self, b, s):
        elbow, wrist, action = self.gesture(s)
        shoulder = b @ V((s*.401, 0, 1.132))
        elbow, wrist = shoulder + V(elbow), shoulder + V(wrist)
        forearm, palm_angle = Matrix.Identity(3), 0
        if self.reply and (s < 0 or self.name in ('ume', 'mugi')):
            upper, lower, palm_angle = REPLIES[self.name]
            # Rotate around each joint without changing segment lengths.
            forearm = Matrix.Rotation(radians(s*lower), 3, 'Y')
            delta = forearm @ (wrist - elbow)
            elbow = shoulder + Matrix.Rotation(radians(s*upper), 3, 'Y') @ (elbow - shoulder)
            wrist = elbow + delta
        self.ball(I, self.skin, shoulder, (.15, .153, .147))
        self.limb(self.skin, shoulder, elbow, [(0, .146), (.461, .124), (1, .094)])
        if self.name in ('mugi', 'nagi'):
            self.ball(I, self.top, shoulder, (.17, .175, .173))
            self.limb(self.top, shoulder, elbow, [(0, .174), (.514, .149)])
            self.limb(self.trim, shoulder, elbow, [(.451, .162), (.531, .152)])
        self.ball(I, self.skin, elbow, (.096, .097, .096))
        self.limb(self.skin, elbow, wrist, [(0, .094), (.22, .105), (.924, .07), (1.11, .073)])
        if s < 0:
            self.limb(self.shorts, elbow, wrist, [(.738, .1), (.89, .094)])
            watch = wrist.lerp(elbow, .186) + forearm @ V((-.085, -.029, 0))
            self.ball(I, INK, watch, (.038, .111, .103))
            self.ball(I, self.trim, watch + V((-.021, -.015, 0)), (.026, .074, .071))
        if action == 'fist':
            p = wrist + (wrist-elbow).normalized()*.101
            self.ball(I, self.skin, p, (.114, .125, .134))
            self.ball(I, self.skin, p+V((-.06, -.083, .036)), (.049, .057, .075))
        else:
            palm = frame(wrist, roll=s*palm_angle, yaw=-23)
            self.ball(palm, self.skin, (0, 0, .116), (.119, .065, .143))
            for i in range(4):
                x = (i-1.5)*.052
                length = (.289, .345, .386, .36)[i]
                if action == 'peace' and i < 2:
                    continue
                end_x = x*1.61 if action != 'peace' else -.066+.19*(i-2)
                self.tube(palm, self.skin, [(x, 0, .16), (end_x, 0, length)], [.033, .023])
                self.ball(palm, self.skin, (end_x, 0, length), (.023, .027, .029))
            self.tube(palm, self.skin, [(-s*.066, 0, .089), (-s*.189, -.035, .217)], [.049, .03])

    def pose(self):
        if self.cheer:
            b = frame((0, 0, 0), 0, (-3, 3, 0, -5, 6)[self.k])
        else:
            b = frame((0, 0, 0), (13, 10, 19, 8, 16)[self.k],
                      yaw=13 if self.name in ('ume', 'nagi') else -9)
        self.torso(b)
        for s in (-1, 1):
            self.arm(b, s)
            self.leg(s)
        h = frame(b @ V((0, -.09, 1.981)), -5 if self.cheer else 0,
                  (6, -6, 2, -8, 9)[self.k] if self.cheer else -2,
                  -10 if self.cheer else (-16, -28, -38, -16, -29)[self.k])
        self.face_details(h)
        self.hairstyle(h)
        return self


def light(location, energy, size, color):
    bpy.ops.object.light_add(type='AREA', location=location)
    lamp = bpy.context.object
    lamp.rotation_euler = (V((0, 0, .47))-lamp.location).to_track_quat('-Z', 'Y').to_euler()
    lamp.data.energy, lamp.data.size, lamp.data.color = energy, size, color


def studio(samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.max_bounces = 3
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 91
    scene.view_settings.view_transform = 'Standard'
    scene.world = bpy.data.worlds.new('Studio')
    scene.world.color = (.36, .35, .43)
    light((2, -5, 6), 512, 4, (1, .931, .852))
    light((-4, -2, 2), 198, 4, (.841, .938, 1))
    light((0, -4, -2), 111, 5, (1, .83, .768))
    light((-2, 3, 5), 700, 3, (1, .848, .74))
    return scene


def render(name, pose, options):
    scene = studio(16 if options.percent == 100 else 4)
    scene.render.resolution_x, scene.render.resolution_y = 480, 640
    scene.render.resolution_percentage = options.percent
    athlete = Athlete(name, pose).pose()
    athlete.build()
    angle = 14 if athlete.cheer else (70 if name in ('ume', 'nagi') else 53)
    view = frame((0, 0, 0), 85, yaw=-angle)
    # Use a shared camera for both gestures, even when arms change the bounds.
    reference = Athlete(name, 'cheer').pose() if athlete.reply else athlete
    projected = [view.inverted() @ point for point in reference.vertices]
    x, y = ([p[i] for p in projected] for i in (0, 1))
    center = V(((max(x)+min(x))*.5, (max(y)+min(y))*.5, 12))
    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object
    scene.camera.matrix_world = view @ Matrix.Translation(center)
    scene.camera.data.type = 'ORTHO'
    scene.camera.data.ortho_scale = max((max(x)-min(x))*4/3, max(y)-min(y))*1.062
    scene.render.filepath = str(options.output / f'{name}-{pose}.webp')
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--runner', choices=CAST)
    parser.add_argument('--pose', choices=POSES)
    parser.add_argument('--percent', type=int, default=100)
    parser.add_argument('--output', type=Path, default=OUT)
    opts = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    opts.output.mkdir(parents=True, exist_ok=True)
    for runner in [opts.runner] if opts.runner else CAST:
        for pose in [opts.pose] if opts.pose else POSES:
            render(runner, pose, opts)
