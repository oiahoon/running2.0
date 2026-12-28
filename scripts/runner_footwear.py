"""Sora's leg mesh and race kit, following the ankle targets in relay_motion."""
from math import cos, radians, sin, tau

from mathutils import Matrix, Vector

IVORY, KNIT, MESH = 'FFF5E7', 'F6F6FA', 'FFE7CE'
CORAL, LACE, RUBBER = 'FF704F', 'D84C38', '3B2C31'


def axis(origin, up):
    """Local +Y points towards the calf, +Z towards the hip."""
    z = up.normalized()
    y = z.cross(Vector((1, 0, 0))).normalized()
    basis = Matrix((y.cross(z), y, z)).transposed().to_4x4()
    return Matrix.Translation(origin) @ basis


def leg_mesh(model, thigh, calf, joint):
    # Continuously loft the calf through the kneecap into the quadriceps.
    # Rows are distance from knee, half-width, half-depth and posterior offset.
    rings = []
    for basis, rows in (
        (calf, [(-.95, .056, .067, 0), (-.72, .066, .074, .006),
                (-.56, .086, .094, .018), (-.39, .114, .124, .029),
                (-.28, .119, .135, .032), (-.19, .108, .12, .017)]),
        (joint, [(0, .104, .127, -.018)]),
        (thigh, [(.18, .117, .133, .001), (.245, .129, .147, -.004),
                 (.416, .152, .17, -.012), (.572, .17, .185, -.01),
                 (.754, .182, .194, .005), (.91, .18, .193, .012)]),
    ):
        for z, x, y, offset in rows:
            rings.append([basis @ Vector((x*sin(a), offset-y*cos(a), z))
                          for a in (tau*i/16 for i in range(16))])
    # Round the knee after posing. Two Chaikin passes turn the three sharp
    # bends into a continuous arc, with the outer loops fixed at calf and thigh.
    knee = rings[4:9]
    # Prevent the back of the knee folding through itself at peak recovery.
    bend = 1 - thigh.col[2].dot(calf.col[2])
    for i in range(16):
        rear = max(0, -cos(tau*i/16))
        for j in (1, 2, 3):
            line = knee[0][i].lerp(knee[4][i], j/4)
            knee[j][i] = knee[j][i].lerp(line, .65*bend*rear)

    for _ in range(2):
        rounded = [knee[0]]
        for before, center, after in zip(knee, knee[1:], knee[2:]):
            for neighbor in (before, after):
                rounded.append([p.lerp(q, .25) for p, q in zip(center, neighbor)])
        knee = rounded + [knee[-1]]
    model.shell(rings[:4] + knee + rings[9:], model.skin)


def shorts(model, thigh, s):
    # A flared, overlapping dolphin hem. The cream binding turns upwards
    # at the split, then curves back to the waist along the outer seam.
    def panel(height, width, depth, split):
        points = []
        for i in range(40):
            a = tau*i/40
            side = s*sin(a)
            edge = .21*(1+side) + .58*max(0, side)**10
            points.append(thigh @ Vector((width*sin(a), -depth*cos(a), height+split*edge)))
        return points

    model.shell([panel(.627, .22, .235, .199), panel(.685, .22, .232, .172),
                 panel(.807, .224, .243, .087), panel(.957, .217, .247, 0),
                 panel(1.036, .19, .22, 0)], model.shorts)
    model.shell([panel(.625, .223, .237, .2), panel(.652, .224, .238, .199)], IVORY)
    model.tube(thigh, IVORY, [(s*.221, 0, .839), (s*.222, -.015, .894),
                              (s*.212, -.039, .96), (s*.187, -.06, 1.036)],
               [.014, .014, .013, .01])


def trainer(model, foot):
    # The three contact edges match the heel and toe pivots in plant().
    # Give the forefoot a rounded toe box and draw in the waist at the arch.
    def section(z, front, heel, radius, rise=0):
        row = []
        for i in range(24):
            a = tau*i/24
            t = (1-cos(a))*.5
            width = radius * (1+.18*cos(a)-.13*max(0, 1-abs(t-.59)*5))
            row.append(foot @ Vector((width*sin(a), -front+(heel+front)*t, z+rise*cos(a)**2)))
        return row

    def shell(color, *rows):
        model.shell([section(*row) for row in rows], color)

    shell(RUBBER, (-.179, .443, .137, .119), (-.17, .452, .14, .127),
          (-.153, .47, .148, .13))
    shell(IVORY, (-.157, .465, .145, .128), (-.13, .473, .156, .136),
          (-.08, .482, .158, .134), (-.069, .47, .15, .13, .035))
    shell(CORAL, (-.075, .476, .15, .135, .029), (-.047, .474, .149, .134, .035),
          (-.038, .435, .133, .124, .041))
    shell(MESH, (-.046, .434, .132, .128, .036), (.011, .4, .12, .124),
          (.036, .315, .114, .113), (.072, .211, .105, .103), (.09, .13, .1, .094))

    # Wraparound heel counter, coral tongue and alternating lace crossings.
    model.stack(foot, CORAL, [(-.061, .105, .123, .022), (-.011, .118, .126, .021),
                              (.054, .1, .092, .044), (.104, .062, .053, .067)], 16)
    model.stack(foot, LACE, [(.067, .098, .113, -.008), (.096, .097, .119, -.01)], 16)
    model.ball(foot, CORAL, (0, -.116, .083), (.067, .05, .049), 12)
    for i in range(4):
        y, z = -.281+i*.045, .049+i*.015
        model.tube(foot, LACE, [(-.065, y, z-.02), (0, y+.009, z+.009),
                                (.065, y+.021, z-.012)], [.009, .013, .009])


def draw_leg(model, s, hip, knee, ankle, toe, turn):
    thigh = axis(knee, hip-knee)
    calf = axis(knee, knee-ankle)
    leg_mesh(model, thigh, calf, axis(knee, hip-ankle))
    shorts(model, thigh, s)

    # Low knitted cuff follows the shin. Only the shoe rotates at the ankle.
    model.stack(calf, KNIT, [(-1.04, .071, .077, 0), (-.97, .08, .083, 0),
                             (-.91, .076, .079, 0), (-.825, .071, .08, .003),
                             (-.788, .076, .082, .005), (-.778, .073, .08, .005)], 16)
    foot = (Matrix.Translation(ankle) @ Matrix.Rotation(radians(s*turn), 4, 'Z')
            @ Matrix.Rotation(radians(toe), 4, 'X'))
    trainer(model, foot)
