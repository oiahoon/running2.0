"""Technical singlet and sports watch, in the same colours as the atlas."""
from math import cos, sin, radians, tau
from mathutils import Matrix, Vector

I = Matrix.Identity(4)
MINT, PINE = '65DDA2', '1A4035'


def torso(m, b):
    # The singlet's top edge forms the armholes and a scooped neckline.
    m.stack(b, m.skin, [(.97,.34,.205,0),(1.12,.377,.175,0),(1.21,.34,.15,0),
                        (1.28,.244,.168,.004),(1.34,.143,.14,-.01),(1.43,.119,.132,-.03),
                        (1.62,.143,.146,-.078),(1.69,.154,.144,-.091)], 28)
    m.stack(I, m.shorts, [(-.261,.327,.208,.024),(-.16,.407,.263,.024),
                          (-.057,.423,.28,.02),(.12,.358,.243,0)], 24)
    m.stack(I, '112E24', [(.037,.39,.266,.009),(.098,.386,.261,.008),
                          (.122,.368,.253,0)], 24)
    # Cross-sections share a parameterisation so the trim follows the folds.
    sections = [
        (.045,.428,.302,.006),(.115,.41,.285,.006),(.21,.38,.262,.01),
        (.34,.355,.253,.019),(.37,.359,.251,.016),(.405,.345,.238,.018),
        (.56,.335,.234,.008),(.676,.351,.25,-.007),(.805,.366,.286,-.029),
        (.899,.38,.295,-.033),(.95,.382,.281,-.024),(1.06,.365,.241,-.011),
        (1.154,.37,.222,-.005),(1.25,.346,.201,.004),(1.31,.229,.168,0),
    ]

    def point(a, z, seam=0):
        for lower, upper in zip(sections, sections[1:]):
            if z <= upper[0]:
                fraction = (z-lower[0])/(upper[0]-lower[0])
                x, y, offset = [l+(u-l)*fraction for l, u in zip(lower[1:], upper[1:])]
                fold = (.004*sin(11*a+z*4)+.005*sin(17*a-z*3))*max(0, 1-z)
                return b @ Vector(((x+seam+fold)*sin(a), offset-(y+seam+fold)*cos(a), z))
        raise ValueError(z)

    def edge(a):
        return 1.296 - .404*abs(sin(a))**9 - (.16 if cos(a) > 0 else .075)*cos(a)**6

    angles = [i*tau/64 for i in range(64)]
    # Cut the mint stripe directly into the cloth. Its two edges share
    # vertices with the ivory and forest panels, including around the back.
    hem = [.071+.011*sin(a*2) for a in angles]
    cut = [max(z, .257+.44*sin(a)+.124*sin(a)**3) for z,a in zip(hem,angles)]
    piping = [max(z, .313+.44*sin(a)+.104*sin(a)**3) for z,a in zip(hem,angles)]
    rim = [edge(a) for a in angles]

    def band(low, high, color, subdivisions):
        def ring(t):
            return [point(a,l+(h-l)*t) for a,l,h in zip(angles,low,high)]
        lower = ring(0)
        for j in range(1,subdivisions+1):
            upper = ring(j/subdivisions)
            for i in range(len(angles)):
                quad = [lower[i-1],lower[i],upper[i],upper[i-1]]
                if (quad[0]-quad[3]).length + (quad[1]-quad[2]).length > .0001:
                    m.face(quad,color)
            lower = upper
        return lower

    band(hem,cut,PINE,9)
    band(cut,piping,MINT,1)
    neckline = band(piping,rim,m.top,15)
    for arc in (neckline[:33],neckline[32:]+[neckline[0]]):
        m.tube(I,PINE,arc,[.019]*len(arc),12)
    for s in (-1,1):
        strap = [(s*.35,-.111,.952),(s*.314,-.153,1.084),
                 (s*.297,-.145,1.204),(s*.272,-.089,1.277),
                 (s*.248,.013,1.301),(s*.292,.128,1.233),(s*.316,.152,1.079)]
        m.tube(b,m.top,strap,[.028,.045,.052,.05,.046,.046,.03],12)
        m.tube(b,PINE,[(x+s*.035,y-.025,z+.01) for x,y,z in strap],[.015]*7)


def draw_arm(m, side, shoulder, elbow, wrist, action, palm_angle):
    m.ball(I,m.skin,shoulder,(.136,.145,.14),14)
    m.limb(m.skin,shoulder,elbow,[(0,.133),(.13,.135),(.26,.119),(.46,.116),
                                  (.62,.111),(.85,.09),(1,.083)])
    m.ball(I,m.skin,elbow,(.087,.09,.091),12)
    m.limb(m.skin,elbow,wrist,[(0,.083),(.13,.097),(.32,.095),(.62,.073),
                               (.88,.061),(1.065,.063)])
    if side > 0:
        m.limb('DD3C27',elbow,wrist,[(.704,.084),(.718,.086),(.864,.081),(.878,.078)])
        normal = Vector((.973,-.23,0))
        along = (wrist-elbow).normalized()
        tangent = normal.cross(along).normalized()
        normal = along.cross(tangent)
        dial = Matrix((along,tangent,normal)).transposed().to_4x4()
        dial.translation = wrist.lerp(elbow,.207)+normal*.082
        m.stack(dial,'182838',[(-.029,.095,.095,0),(.014,.099,.099,0),(.025,.094,.094,0)],24)
        m.stack(dial,'B43125',[(.025,.092,.092,0),(.032,.088,.088,0)],24)
        m.stack(dial,'091420',[(.032,.078,.078,0),(.035,.078,.078,0)],24)
        arc = [(.057*cos(i*.26),.057*sin(i*.26),.038) for i in range(18)]
        m.tube(dial,MINT,arc,[.009]*len(arc))
        m.ball(dial,'FF704F',(.018,-.095,0),(.024,.014,.014))
    if action == 'wave':
        palm = Matrix.Translation(wrist) @ Matrix.Rotation(radians(-20),4,'Z') @ Matrix.Rotation(radians(-palm_angle),4,'Y')
        m.ball(palm,m.skin,(0,0,.1),(.101,.053,.122),12)
        for i,z in enumerate((.253,.299,.332,.31)):
            x = (i-1.5)*.045
            end = (x*1.56,-.014,z)
            m.tube(palm,m.skin,[(x,0,.154),(x*1.21,.003,z*.75),end],[.026,.023,.019])
            m.ball(palm,m.skin,end,(.019,.019,.019))
        m.tube(palm,m.skin,[(.046,0,.067),(.119,-.023,.123),(.151,-.036,.188)],[.046,.033,.019])
