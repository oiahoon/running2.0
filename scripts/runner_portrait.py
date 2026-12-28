"""Sora in local head coordinates, facing -Y. Hair and ribbons share one tie."""

from math import cos, sin, tau
from mathutils import Matrix, Vector


TIE = (0, .465, .454)
INK, CHOCOLATE, CHESTNUT, LIGHT = '27191F', '38272B', '593C39', '956257'
RED, GARNET = 'ED3A27', '922222'


def _lock(m, h, points, color, shine=None, normal=(0, -1, 0), depth=.57):
    """Sweep a tapered elliptical lock along a spline. Paint the light on
    the surface itself to keep a single ink contour around each lock."""
    p = [Vector(v) for v in points]
    knots = [p[0], *p, p[-1]]
    samples = []
    for a, b, c, d in zip(knots, knots[1:], knots[2:], knots[3:]):
        for t in (0, .25, .5, .75):
            samples.append(b + .5*t*((c-a) + t*((2*a-5*b+4*c-d) + t*(3*(b-c)+d-a))))
    samples.append(p[-1])
    rings = []
    axis = Vector(normal)
    for i, point in enumerate(samples):
        tangent = (samples[min(i+1, len(samples)-1)] - samples[max(0, i-1)]).xyz.normalized()
        wide = axis.cross(tangent).normalized()
        axis = tangent.cross(wide).normalized()
        r = max(.001, point.w)
        rings.append([h @ (point.xyz + r*(wide*sin(j*tau/12) - axis*depth*cos(j*tau/12)))
                      for j in range(12)])
    m.face(rings[0][::-1], color)
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        # Broken copper glints change width and taper towards the tips.
        t = i/(len(rings)-1)
        for j in range(12):
            paint = color
            if shine and ((j == 6 and .11 < t < .43) or (j == 7 and .23 < t < .38)):
                paint = shine
            elif j in (10, 11, 0, 1):
                paint = GARNET if color == RED else INK
            m.face([a[j-1], a[j], b[j], b[j-1]], paint)
    m.face(rings[-1], color)


def _eye(m, h, s, expression):
    # A low almond lid with winged outer corner. The pupils sit slightly
    # inboard, to look straight ahead on a curved face.
    e = h @ Matrix.Translation((s*.184, -.439, -.069)) @ Matrix.Rotation(s*.43, 4, 'Z')
    if expression == 'blink':
        m.tube(e, INK, [(-s*.105, .001, 0), (-s*.044, -.012, -.021),
                         (s*.041, -.014, -.017), (s*.13, .001, .018)], [.003, .014, .015, .001])
    else:
        lift = .009 if expression == 'smile' else 0
        eye = e @ Matrix.Translation((0, 0, lift))
        m.ball(eye, 'FFFAF5', (0, 0, 0), (.111, .023, .06), 16)
        m.ball(eye, INK, (-s*.008, -.018, .001), (.063, .014, .066), 16)
        m.ball(eye, 'A34B2D', (-s*.008, -.03, -.008), (.052, .007, .051), 16)
        m.ball(eye, 'E98B48', (-s*.009, -.036, -.037), (.032, .004, .014))
        m.ball(eye, '311920', (-s*.008, -.036, .014), (.033, .007, .045), 12)
        for x, z, r in ((-.029, .029, .016), (.026, -.022, .007)):
            m.ball(eye, 'FFFFFF', (x-s*.008, -.043, z), (r, r*.48, r))
        m.tube(eye, INK, [(-s*.114, .003, -.01), (-s*.084, -.01, .038),
                           (-s*.035, -.026, .062), (s*.031, -.026, .064),
                           (s*.086, -.014, .044), (s*.11, -.004, .012),
                           (s*.14, 0, .046)], [.002, .009, .014, .018, .018, .011, .001])
        m.tube(eye, INK, [(s*.065, -.019, .049), (s*.11, -.019, .067),
                           (s*.118, -.019, .083)], [.011, .005, .001])
        m.tube(eye, 'A85640', [(-s*.088, 0, .072), (-s*.031, -.014, .096),
                                (s*.061, -.012, .09)], [.001, .005, .001])
    m.tube(e, CHOCOLATE, [(-s*.109, 0, .115), (-s*.06, -.014, .147),
                          (s*.013, -.021, .16), (s*.074, -.013, .155),
                          (s*.122, .001, .131)], [.004, .016, .017, .012, .001])


def _hair(m, h):
    def scalp(a, t):
        phi = (1.12 + .66*(1-cos(a))) * (1-t)
        return Vector((.479*sin(phi)*sin(a), .048-.573*sin(phi)*cos(a), .026+.594*cos(phi)))

    m.shell([[h @ scalp(tau*i/36, t) for i in range(36)]
             for t in (0, .07, .16, .26, .38, .52, .67, .8, .91, .98)], CHOCOLATE)
    for s in (-1, 1):
        # Hair combed back from the temples, converging under the tie.
        for k in range(3):
            _lock(m, h, [(s*.216, -.31, .391-.112*k, .055),
                         (s*(.381+.033*k), -.161, .322-.133*k, .103),
                         (s*(.407+.03*k), .129, .324-.14*k, .099),
                         (s*.287, .414, .41-.089*k, .084),
                         (s*.051, .491, .464, .016)], (CHESTNUT, CHOCOLATE, CHOCOLATE)[k],
                  CHESTNUT if k else LIGHT, (s, 0, .27))
        # Separate, fine temple locks curl away from each cheek.
        _lock(m, h, [(s*.297, -.359, .25, .045), (s*.398, -.272, .093, .041),
                     (s*.441, -.201, -.106, .028), (s*.487, -.155, -.34-.046*s, .019),
                     (s*.443, -.138, -.519-.046*s, .009), (s*.345, -.12, -.574-.046*s, .001)],
              CHOCOLATE, CHESTNUT)
        _lock(m, h, [(s*.411, -.229, .016, .018), (s*.485, -.141, -.184, .014),
                     (s*.537, -.138, -.37, .007), (s*.493, -.145, -.466, .001)], CHOCOLATE)
        _lock(m, h, [(s*.187, -.317, .476, .017), (s*.409, -.23, .325, .014),
                     (s*.532, -.148, .086, .011), (s*.504, -.135, -.061, .002)], INK)
    # The uneven part and curved fringe frame the brow without covering the eyes.
    _lock(m, h, [(.043, -.344, .391, .052), (.168, -.38, .475, .099),
                 (.323, -.356, .314, .116), (.425, -.21, .105, .073),
                 (.483, -.159, -.056, .028), (.442, -.12, -.157, .001)], CHOCOLATE, LIGHT)
    _lock(m, h, [(.058, -.403, .352, .039), (.143, -.463, .34, .048),
                 (.247, -.434, .197, .02), (.271, -.406, .042, .001)], CHOCOLATE, CHESTNUT)
    for i in range(3):
        _lock(m, h, [(.052, -.375, .398, .04), (-.117+.074*i, -.385-.028*i, .477, .09-.02*i),
                     (-.312+.108*i, -.378-.066*i, .286+.016*i, .105-.024*i),
                     (-.441+.155*i, -.236-.135*i, .069+.04*i, .059-.018*i),
                     (-.505+.188*i, -.146-.186*i, -.112+.07*i, .013-.004*i),
                     (-.459+.157*i, -.103-.19*i, -.182+.087*i, .001)],
              (CHOCOLATE, CHESTNUT, CHOCOLATE)[i], LIGHT)
    m.ball(h, CHOCOLATE, (0, .381, .41), (.203, .176, .181), 12)
    m.tube(h, RED, [(0, .405, .416), TIE, (0, .513, .47)], [.166, .183, .166], 16)
    return TIE


def draw_head(model, h, expression='run'):
    """Model the face and tied hair. Return the untransformed tail pivot."""
    m = model
    m.stack(h, m.skin, [
        (-.578, .03, .068, -.264), (-.559, .082, .121, -.233),
        (-.476, .198, .258, -.165), (-.376, .297, .358, -.094),
        (-.294, .353, .417, -.051), (-.175, .41, .463, -.015),
        (-.093, .435, .481, .006), (.004, .439, .489, .013),
        (.151, .448, .492, .021), (.286, .411, .448, .034),
        (.42, .349, .384, .036), (.551, .187, .227, .028)
    ], 32)
    for s in (-1, 1):
        m.ball(h, m.skin, (.438*s, -.028, -.147), (.076, .074, .126), 12)
        m.ball(h, 'CF7859', (.461*s, -.076, -.146), (.037, .026, .075))
        m.tube(h, m.skin, [(.447*s, -.095, -.131), (.473*s, -.096, -.148),
                           (.449*s, -.095, -.197)], [.011, .014, .007])
        _eye(m, h, s, expression)
    # Angular nose ridge with a single narrow tip and upturned lip corners.
    m.stack(h, m.skin, [(-.249, .019, .035, -.455), (-.219, .042, .072, -.486),
                        (-.197, .029, .065, -.478), (-.061, .015, .033, -.452)], 6)
    mouth = h @ Matrix.Translation((0, -.457, -.347)) @ Matrix.Rotation(.24, 4, 'X')
    lift = .03 if expression == 'smile' else .015
    m.tube(mouth, '713126', [(-.124, .016, lift), (-.093, .009, .002), (-.04, -.004, -.004),
                             (0, -.008, -.006), (.045, -.004, -.004), (.098, .009, .002),
                             (.122, .016, lift)], [.001, .007, .006, .006, .006, .007, .001])
    m.ball(mouth, 'E58766', (0, -.004, -.023), (.06, .01, .015))
    m.ball(mouth, 'FFF1DE', (.012, -.015, -.024), (.022, .003, .005))
    return _hair(m, h)


def draw_tail(model, h, t):
    """Swing loose locks from rest (0) to full stride (1) about the tie."""
    base = h @ Matrix.Translation(TIE)
    for i in range(-2, 3):
        lift = .172-.039*abs(i)
        end = 1.12-.064*abs(i)+.034*i
        _lock(model, base, [(.034*i, .013, .031, .051),
                            (.057*i, .218, lift, .118), (.084*i, .398+.119*t, .022+.068*t, .102),
                            (.103*i, .437+.412*t, -.315+.283*t, .121-.02*abs(i)),
                            (.079*i, .36+.736*t, -.679+.527*t, .089),
                            (.095*i, .32+.949*t, -.9+.724*t+.045*i, .036),
                            (.113*i, .497+.921*t, -end+.937*t, .001)],
              (CHOCOLATE, CHESTNUT, CHOCOLATE, CHOCOLATE, CHESTNUT)[i+2], LIGHT,
              (i*.38, -.26, 1))
    for s in (-1, 1):
        _lock(model, base, [(.054*s, .011, .041, .014), (.173*s, .28, .192, .013),
                            (.268*s, .517+.18*t, -.112+.184*t, .013),
                            (.239*s, .574+.49*t, -.637+.41*t, .009),
                            (.163*s, .646+.61*t, -.781+.78*t, .001)],
              CHOCOLATE, normal=(s, 0, .3))
    # Two independently tapered vermilion tails, cut on the bias.
    for i in (0, 1):
        _lock(model, base, [(-.151, -.01, .045, .031), (-.213-.019*i, .026+.085*t, -.158, .031),
                            (-.25-.067*i, .107+.432*t, -.491+.142*t, .029),
                            (-.36-.044*i, .226+.514*t, -.788+.374*t, .033),
                            (-.33-.137*i, .195+.763*t+.121*i, -1.054-.146*i+.613*t, .042)],
              RED, normal=(.64, -.77, 0), depth=.135)
