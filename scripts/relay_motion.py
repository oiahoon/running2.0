"""Sora's endurance stride, braking step and planted wave for Blender."""
from math import cos, radians, sin, sqrt, tau

from mathutils import Euler, Matrix, Vector


# Local axes: lateral, back, up. The treadmill travels 5.36 model units
# between strikes of the same foot. At 172 steps/min a stride takes 698 ms.
FLOOR = -2.173
STRIDE = 5.36


def ease(t):
    t = max(0, min(1, t))
    return t*t*(3-2*t)


def foot_roll(phase):
    # Roll from the heel onto a level sole, then push off about the toe.
    # The contact point keeps a constant backward speed through stance.
    pitch = -5 * max(0, 1-17*phase)**2 + 54 * max(0, (phase-.135)/(1/3-.135))**1.55
    pivot = -.137 if pitch < 0 else .443
    angle = radians(pitch)
    y = -.47 + STRIDE*phase + pivot*(cos(angle)-1) - .179*sin(angle)
    return Vector((y, 0, pitch))


# Swing landmarks are ankle position, clearance below the shoe, and pitch.
# The heel recovers behind the runner, folds under the hip and extends
# forward before the foot starts sweeping back down toward the next strike.
SWING = (
    foot_roll(1/3), (1.34, .354, 75), (1.238, .67, 80),
    (.859, .61, 71), (.447, .48, 54), (.048, .4, 35),
    (-.43, .262, 14), (-.805, .21, -3), foot_roll(0),
)


def step(phase):
    if phase <= 1/3:
        return foot_roll(phase)
    index, t = divmod((phase-1/3)*12, 1)
    a, b, c, d = (Vector(SWING[max(0, min(int(index)+i, 8))]) for i in (-1, 0, 1, 2))
    return b + .5*t*((c-a) + t*((2*a-5*b+4*c-d) + t*(3*(b-c)+d-a)))


def plant(s, phase, greeting, launch):
    y, gap, pitch = step(phase)
    width = .132 + .062*max(0, sin(tau*(phase-1/3)*.75))
    if launch is not None:
        # Drive off the waving side. Start with its sole flat at y = −.09,
        # then accelerate through the same toe roll as a running stance.
        if s < 0:
            start = (.47-.09) / STRIDE
            y, gap, pitch = foot_roll(start + (1/3-start)*launch**1.8)
            width = .28 + (width-.28)*ease(launch)
        else:
            # Unload the other foot, lift the heel and swing the knee
            # through. Delay extension of the shin until just before flight.
            lift = max(0, (launch-.12)/.88)
            fold = sin(tau/2*lift)**2
            y = .11 + (y-.11)*launch**3
            gap = gap*ease(lift) + .115*fold
            pitch = pitch*ease(lift) + 27*fold
            width = .31 + (width-.31)*ease(lift)
    elif greeting:
        # Absorb the last landing on the lead foot. The recovery foot
        # swings down alongside it and stays planted throughout the wave.
        if s < 0:
            brake = 1-max(0, 1-greeting/.65)**3
            y += (-.09-y)*brake
            pitch *= 1-ease(greeting/.17)
            width += (.28-width)*ease(greeting/.65)
        else:
            settle = 1-max(0, 1-greeting/.72)**2
            y += (.11-y)*settle
            gap *= 1-ease(greeting/.68)
            pitch *= 1-ease(greeting/.64)
            width += (.31-width)*ease(greeting/.6)

    # Match the heel, outsole and rounded toe in draw_leg.
    angle = radians(pitch)
    sole = max(y0*sin(angle)+z0*cos(angle) for y0, z0 in
               ((-.137, .179), (.443, .179), (.470, .153), (.482, .08)))
    return Vector((s*width, y, FLOOR+gap+sole)), pitch


def knee_joint(hip, ankle, s):
    # Two-link inverse kinematics keeps both bone lengths constant even
    # when the planted ankle and the runner's pelvis move independently.
    axis = ankle-hip
    distance = axis.length
    axis.normalize()
    bend = Vector((s*.105, -1, 0))
    bend = (bend-axis*bend.dot(axis)).normalized()
    along = (.99**2-.98**2+distance**2)/(2*distance)
    return hip + axis*along + bend*sqrt(max(0, .99**2-along**2))


def relaxed_hand(body, elbow, wrist, side, curl):
    # Keep the palm edge on the forearm axis and curl the fingers inward.
    up = (elbow-wrist).normalized()
    forward = up.cross(Vector((1, 0, 0))).normalized()
    palm = Matrix((forward.cross(up), forward, up)).transposed().to_4x4()
    palm.translation = wrist
    body.ball(palm, body.skin, (0, 0, -.102), (.065, .1, .123))
    for i, length in enumerate((.264, .294, .303, .282)):
        y = (i-1.5)*.046
        body.tube(palm, body.skin, [(0, y, -.147), (-side*(.009+.033*curl), y, -.224),
                                    (-side*(.052+.065*curl), y, -length+.109*curl)],
                  [.032, .028, .02])
    body.tube(palm, body.skin, [(-side*.022, -.056, -.086), (-side*.074, -.095, -.183)], [.045, .032])


def create_body(Athlete, stride, gesture, wave, launch=None):
    """Build one frame and expose the common camera yaw and head anchor."""
    if launch is not None:
        # Rejoin the run at frame 8/24 with the lead knee raised, instead
        # of running the braking step backwards through a heel strike.
        stride, gesture, wave = 1/3, 1-launch, 0
    elif gesture:
        stride = 0
    stand = ease(gesture)
    run = 1-stand
    swing = cos(tau*(stride+.09))
    rise = -.047-.092*cos(2*tau*(stride-.13))
    load = sin(min(1, gesture/.6)*tau/2)
    if launch is not None:
        load = 4*launch*(1-launch)
        swing = cos(tau*(stride+.09-.17*(1-launch)))
    root = Vector((-.045*cos(tau*(stride-.115))*run-.038*stand-.064*load,
                   0, rise*run-.002*stand-.085*load))
    pitch = (9+.8*cos(2*tau*stride))*run + 1.8*stand
    if launch is not None:
        pitch += 4*load
    roll = -1.6*swing*run - (2+wave)*stand
    torso = Euler(tuple(map(radians, (pitch, roll, -8*swing*run)))).to_matrix().to_4x4()

    class MovingAthlete(Athlete):
        def leg(self, s):
            phase = (stride + (.5 if s > 0 else 0)) % 1
            hip = Vector((s*.198, .042*s*swing*run, -.046))
            ankle, toe = plant(s, phase, gesture, launch)
            ankle -= root
            knee = knee_joint(hip, ankle, s)
            self.draw_leg(s, hip, knee, ankle, toe, 4+7*stand)

        def arm(self, b, s):
            shoulder = b @ Vector((s*.398, 0, 1.131))
            palm_angle = 0
            # Reciprocal shoulder swing and elbow flexion, with a short lag
            # between stopping and lifting the greeting hand.
            drive = -s*swing
            upper = radians(-9-37*drive)
            lower = radians(73-43*drive)
            arm = Vector((s*.113, -.635*sin(upper), -.635*cos(upper)))
            hand = Vector((-s*(.082-.044*drive), -.61*sin(lower), -.61*cos(lower)))
            amount = ease((gesture-.08)/.84)
            if s < 0:
                target_arm = Vector((-.505, -.146, -.363))
                target_hand = Vector((-.074, -.142, .592))
                forearm = Matrix.Rotation(radians(-20*wave), 3, 'Y')
                target_hand = forearm @ target_hand
                palm_angle = -8+36*wave
                action = 'wave' if amount > .71 else 'relaxed'
            else:
                target_arm = Vector((.117, .084, -.628))
                target_hand = Vector((.01, -.138, -.6))
                action = 'relaxed'
            elbow = shoulder + arm.slerp(target_arm, amount)*.646
            wrist = elbow + hand.slerp(target_hand, amount)*.616
            self.draw_arm(s, shoulder, elbow, wrist, action, palm_angle)
            if action == 'relaxed':
                relaxed_hand(self, elbow, wrist, s, run*(.78+.08*drive))

    body = MovingAthlete()
    body.yaw = 42-30*stand
    body.torso(torso)
    for side in (-1, 1):
        body.arm(torso, side)
        body.leg(side)
    body.vertices = [point+root for point in body.vertices]
    body.head_center = torso @ Vector((0, -.09, 1.885)) + root
    return body
