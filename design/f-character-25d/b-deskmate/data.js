/* Pose data and outfit data for the desk mate. One entry per pose, one per outfit: they multiply.
   Pose: body {pelvis, neck, yaw, hunch}, head {yaw, pitch, roll}, face {...}, arms {L, R}, legs {L, R}, props, marks.
   Arm: w (wrist target, 3D), pole (which way the elbow points), dir (toward the fingers), palm (palm normal), hand (shape).
   L is the character's right side (viewer's left in a front view). Right-side versions come from mirror(). */
(function (root) {
'use strict';
const DM = root.DeskMate || (typeof require !== 'undefined' ? require('./rig.js') : null);
const {POSES} = DM;

// a small body frame so targets can be written relative to the torso ("in front of the chest")
const D2R = Math.PI / 180;
function frame(pelvis, neck, yaw) {
  const up = [0, -1, 0];
  const a = yaw * D2R;
  const X = [Math.cos(a), 0, -Math.sin(a)];
  const F = [-(X[2]) * -1 * 0 + (-1) * X[2] * 1, 0, X[0]];   // cross(up, X) = [-X2*-1? ] written out below
  F[0] = up[1] * X[2] - up[2] * X[1]; F[2] = up[0] * X[1] - up[1] * X[0];
  const at = (x, y, f, from = neck) => [from[0] + X[0] * x + F[0] * f, from[1] + y, from[2] + X[2] * x + F[2] * f].map(v => Math.round(v * 10) / 10);
  const dir = (x, y, f) => [X[0] * x + F[0] * f, y, X[2] * x + F[2] * f].map(v => Math.round(v * 100) / 100);
  return {X, F, at, dir};
}
const round = v => v.map(n => Math.round(n * 10) / 10);

/* ---------------- standing ---------------- */
const STAND = {pelvis: [100, 146, 0], neck: [100, 84, 0]};
{
  const f = frame(STAND.pelvis, STAND.neck, 12);
  POSES.neutral = {
    body: {pelvis: [100, 146, 0], neck: [100, 84, 0], yaw: 12},
    head: {yaw: 14, roll: -3},
    face: {eyes: 'open', lid: .36, brows: 'flat', mouth: 'smirk'},
    arms: {
      L: {w: f.at(-27, 74, 4), pole: f.dir(-.3, 0, -1), dir: f.dir(.08, 1, .2), palm: f.dir(1, 0, 0), hand: 'relax'},
      R: {w: f.at(28, 74, 4), pole: f.dir(.3, 0, -1), dir: f.dir(-.08, 1, .2), palm: f.dir(-1, 0, 0), hand: 'relax'},
    },
    legs: {L: {a: f.at(-8, 0, 1, [100, 243, 0])}, R: {a: f.at(9, 0, -1, [100, 243, 0]), foot: f.dir(.4, 0, 1)}},
  };
}

/* Wrist stretch. Turned to the viewer's left. The NEAR arm is the stretched one: straight out, palm away, fingers up,
   in full view. The far hand comes in from below (elbow dropped, forearm rising) and pulls the fingers back, so
   the picture is one long straight arm ending in a two-hand knot, not two forearms stacked like crossed arms. */
{
  const P = [126, 146, 0], N = [126, 84, 0], yaw = -72;
  const f = frame(P, N, yaw);
  const wR = f.at(-4, 8, 70);
  const wL = f.at(-4, 11, 75.5);
  const back = f.dir(0, 0, -1);
  POSES.wrist = {
    body: {pelvis: P, neck: N, yaw},
    head: {yaw: -34, pitch: 2, roll: 4},
    face: {eyes: 'open', lid: .4, brows: 'one', mouth: 'flat', look: [.9, .1]},
    arms: {
      R: {w: wR, pole: f.dir(.3, .5, -1), dir: norm3([back[0] * .3, -1, back[2] * .3]), palm: f.dir(.25, 0, 1), hand: 'stretch', z: 2},
      L: {w: wL, pole: [0, 1, -.2], dir: norm3([back[0] * .55, -1, back[2] * .55]), palm: f.dir(.35, 0, -1), hand: 'tipgrip', handZ: 10.5},
    },
    legs: {L: {a: f.at(-9, 0, -1, [P[0], 243, 0])}, R: {a: f.at(9, 0, 2, [P[0], 243, 0]), foot: f.dir(.5, 0, 1)}},
  };
}
function norm3(v) { const l = Math.hypot(...v); return v.map(n => Math.round(n / l * 100) / 100); }

/* Shoulder stretch: turned to the viewer's right; the near arm crosses the chest, the far hand hooks it above the
   elbow and pulls it in. */
{
  const P = [96, 146, 0], N = [96, 84, 0], yaw = 34;
  const f = frame(P, N, yaw);
  const wL = f.at(36, 9, 16);
  const hookAt = f.at(6, 13, 19);
  POSES.shoulder = {
    body: {pelvis: P, neck: N, yaw},
    head: {yaw: 6, roll: -6, pitch: 2},
    face: {eyes: 'open', lid: .42, brows: 'low', mouth: 'pout', look: [-.5, 0]},
    arms: {
      L: {w: wL, pole: f.dir(0, .3, -1), dir: f.dir(1, .1, .1), palm: f.dir(0, 0, -1), hand: 'relax', z: 3},
      R: {w: hookAt, pole: f.dir(.4, 1, .3), dir: f.dir(-1, -.25, .3), palm: f.dir(0, .25, -1), hand: 'hook', z: 4, handZ: 3},
    },
    legs: {L: {a: f.at(-9, 0, 1, [P[0], 243, 0])}, R: {a: f.at(9, 0, -1, [P[0], 243, 0]), foot: f.dir(.4, 0, 1)}},
  };
}

/* Reach up: front on, arms long, open hands well clear of the head, up on the toes. Four keys make the loop. */
function reachPose(k) {
  // k: 0 arms down, 1 arms out at shoulder height, 2 overhead, 3 overhead on tiptoe
  const lift = k === 3 ? 6 : 0;
  const P = [100, 146 - lift, 0], N = [100, 84 - lift, 0];
  const W = [
    [[74, 160, 5], [126, 160, 5], [.1, 1, .1], 'relax'],
    [[48, 92, 10], [152, 92, 10], [-1, -.3, .2], 'open'],
    [[80, 12, 2], [120, 10, 2], [-.1, -1, 0], 'open'],
    [[81, 4 - lift, 2], [119, 2 - lift, 2], [-.1, -1, 0], 'open'],
  ][k];
  const d = W[2];
  return {
    vb: '0 -24 200 284',
    body: {pelvis: P, neck: N, yaw: 6},
    head: {yaw: 6, pitch: [0, -4, -12, -14][k], roll: 0},
    face: [{eyes: 'open', lid: .4, brows: 'flat', mouth: 'flat'}, {eyes: 'open', lid: .3, brows: 'soft', mouth: 'calm'}, {eyes: 'shut', brows: 'up', mouth: 'o'}, {eyes: 'shut', brows: 'up', mouth: 'aah'}][k],
    arms: {
      L: {w: W[0], pole: k === 0 ? [-.3, 0, -1] : [-1, k === 1 ? 1 : 0, -.3], dir: d, palm: k === 0 ? [1, 0, 0] : k === 1 ? [0, 1, .4] : [0, 0, 1], hand: W[3]},
      R: {w: W[1], pole: k === 0 ? [.3, 0, -1] : [1, k === 1 ? 1 : 0, -.3], dir: [-d[0], d[1], d[2]], palm: k === 0 ? [-1, 0, 0] : k === 1 ? [0, 1, .4] : [0, 0, 1], hand: W[3]},
    },
    legs: {L: {a: [92, 243 - (k === 3 ? 7 : 0), 1], tip: k === 3 ? 1 : 0, foot: [-.3, 0, 1]}, R: {a: [108, 243 - (k === 3 ? 7 : 0), 1], tip: k === 3 ? 1 : 0, foot: [.3, 0, 1]}},
    marks: k === 3 ? [['lines', 54, 18, -20], ['lines', 146, 16, 20]] : [],
  };
}
POSES.reach = reachPose(3);
POSES.reach0 = reachPose(0); POSES.reach1 = reachPose(1); POSES.reach2 = reachPose(2); POSES.reach3 = reachPose(3);

/* Neck tilt: ear toward the right shoulder, the right hand over the top of the head resting on the far temple. */
{
  const P = [100, 146, 0], N = [100, 84, 0], yaw = 16;
  const f = frame(P, N, yaw);
  POSES.neck = {
    body: {pelvis: P, neck: N, yaw},
    head: {yaw: 10, roll: -27, pitch: 4},
    face: {eyes: 'shut', brows: 'soft', mouth: 'calm', blush: 1.1},
    arms: {
      L: {w: [112, 32, 8], pole: [-1, -1.2, -.2], dir: norm3([.5, 1, -.1]), palm: [-1, .1, .1], hand: 'flat', z: 2, handZ: 14},
      R: {w: f.at(27, 74, 4), pole: f.dir(.3, 0, -1), dir: f.dir(-.08, 1, .2), palm: f.dir(-1, 0, 0), hand: 'relax'},
    },
    legs: {L: {a: f.at(-8, 0, 1, [100, 243, 0])}, R: {a: f.at(9, 0, -1, [100, 243, 0]), foot: f.dir(.4, 0, 1)}},
  };
}

/* Side bend: front on, hips steady, the right arm arcs over the head to the left; the other hand on the hip. */
{
  POSES.side = {
    vb: '0 -10 200 270',
    body: {pelvis: [100, 146, 0], neck: [121, 88, 0], yaw: 4},
    head: {yaw: 4, roll: 22, pitch: 0},
    face: {eyes: 'open', lid: .55, brows: 'soft', mouth: 'smirk', look: [.4, -.2]},
    arms: {
      L: {w: [150, 22, 2], pole: [-.6, -1, -.3], dir: norm3([1, -.15, 0]), palm: [0, 1, .3], hand: 'flat'},
      R: {w: [121, 146, 7], pole: [1, -.2, -.6], dir: norm3([-.6, .8, .1]), palm: [-.3, 0, 1], hand: 'rest'},
    },
    legs: {L: {a: [86, 243, 0], foot: [-.4, 0, 1]}, R: {a: [116, 243, 0], foot: [.4, 0, 1]}},
    marks: [['arc', 160, 46, 30, 1.1]],
  };
}

/* Look away: turned to a window, a hand flat over the brows like a visor. */
{
  const P = [120, 146, 0], N = [120, 84, 0], yaw = -38;
  const f = frame(P, N, yaw);
  POSES.look = {
    window: 8, windowY: 34,
    body: {pelvis: P, neck: N, yaw},
    head: {yaw: -52, pitch: -4, roll: -3},
    face: {eyes: 'open', lid: .5, brows: 'soft', mouth: 'calm', look: [-1, -.2]},
    arms: {
      R: {w: f.at(3, -41, 21), pole: f.dir(1, .2, -.2), dir: norm3([-.9, .12, .25]), palm: [0, 1, 0], hand: 'shade', handZ: 6},
      L: {w: f.at(-22, 64, 4), pole: f.dir(-1, -.4, -.6), dir: f.dir(.4, .9, .2), palm: f.dir(1, 0, .2), hand: 'rest'},
    },
    legs: {L: {a: f.at(-9, 0, -2, [P[0], 243, 0])}, R: {a: f.at(9, 0, 3, [P[0], 243, 0]), foot: f.dir(.5, 0, 1)}},
    marks: [['sparkle', 66, 40, .8, '#fff4cf']],
  };
}

/* Hello: the hero. A loose three-quarter stand, the scrunchie hand up in a lazy wave. */
{
  const P = [100, 146, 0], N = [100, 84, 0], yaw = 20;
  const f = frame(P, N, yaw);
  POSES.hello = {
    body: {pelvis: P, neck: N, yaw},
    head: {yaw: 14, roll: -6, pitch: 0},
    face: {eyes: 'open', lid: .42, brows: 'one', mouth: 'smirk', look: [.2, 0]},
    arms: {
      L: {w: f.at(-46, -6, 8), pole: f.dir(-.2, 1, -.4), dir: norm3([.15, -1, .1]), palm: f.dir(0, 0, 1), hand: 'wave'},
      R: {w: f.at(24, 68, 8), pole: f.dir(.6, -.2, -1), dir: f.dir(-.3, .8, .3), palm: f.dir(-.3, 0, 1), hand: 'rest'},
    },
    legs: {L: {a: f.at(-10, 0, 2, [100, 243, 0]), foot: f.dir(-.3, 0, 1)}, R: {a: f.at(9, 0, -2, [100, 243, 0]), foot: f.dir(.6, 0, 1)}},
  };
}

/* ---------------- seated: the app states ---------------- */
// One desk set-up: turned to the viewer's right, a desk in front with the laptop's back to us.
function seated(o) {
  const yaw = o.yaw ?? 46;
  const P = o.P || [72, 188, 0];
  const f0 = frame(P, P, yaw);
  const N = o.N || f0.at(0, -62, o.lean || 0, P);
  const f = frame(P, N, yaw);
  const ground = [P[0], 244, 0];
  const pose = {
    vb: '0 60 200 200',
    body: {pelvis: P, neck: N, yaw, hunch: o.hunch || 0},
    head: o.head, face: o.face, arms: o.arms(f, N),
    legs: o.legs || {
      L: {a: f.at(-8, 0, 40, ground), pole: f.dir(0, -.5, 1), foot: f.dir(-.15, 0, 1)},
      R: {a: f.at(9, 0, 38, ground), pole: f.dir(0, -.5, 1), foot: f.dir(.15, 0, 1)},
    },
    chair: f0.at(0, 8, -3, P), chairYaw: yaw,
    desk: o.desk === false ? undefined : Object.assign({at: f0.at(4, -32, 60, P), w: 40, d: 24, z: 16, frontZ: 24, mx: -26, mf: -4}, o.desk || {}),
    deskYaw: yaw + 180,
    marks: o.marks || [],
    headphones: o.headphones,
  };
  return pose;
}
const typing = (f, N) => ({
  L: {w: f.at(-8, 30, 42), pole: [0, 1, -.6], dir: f.dir(.1, .25, 1), palm: [0, 1, 0], hand: 'rest'},
  R: {w: f.at(10, 30, 40), pole: [0, 1, -.6], dir: f.dir(-.1, .25, 1), palm: [0, 1, 0], hand: 'rest'},
});
POSES.fresh = seated({head: {yaw: 34, roll: -3}, face: {eyes: 'open', lid: .3, brows: 'flat', mouth: 'smile', look: [.5, .2]}, arms: typing});
POSES.blink = seated({head: {yaw: 34, roll: -3}, face: {eyes: 'shut', brows: 'flat', mouth: 'smile'}, arms: typing});
POSES.slump = seated({hunch: 1, lean: 16, N: null, head: {yaw: 30, roll: 12, pitch: 16, dy: 4}, face: {eyes: 'tired', lid: .66, brows: 'low', mouth: 'flat', look: [.4, .4]},
  arms: (f) => ({
    L: {w: f.at(-6, 40, 40), pole: [0, 1, -.4], dir: f.dir(.1, .4, 1), palm: [0, 1, 0], hand: 'relax'},
    R: {w: f.at(10, 40, 38), pole: [0, 1, -.4], dir: f.dir(-.1, .4, 1), palm: [0, 1, 0], hand: 'relax'},
  }), marks: [['zz', 116, 92]]});
POSES.due = seated({head: {yaw: 8, roll: -8, pitch: -4}, face: {eyes: 'wide', brows: 'up', mouth: 'o', look: [.1, -.5]},
  arms: (f) => ({
    L: {w: f.at(-30, -38, 12), pole: f.dir(-1, .6, -.4), dir: norm3([0, -1, .05]), palm: f.dir(0, 0, 1), hand: 'point', handZ: 2},
    R: {w: f.at(10, 30, 40), pole: [0, 1, -.6], dir: f.dir(-.1, .25, 1), palm: [0, 1, 0], hand: 'rest'},
  }), marks: [['clock', 26, 84], ['bang', 50, 80]]});
POSES.late = seated({hunch: .35, lean: 6, head: {yaw: 10, roll: 4, pitch: 6}, face: {eyes: 'wide', brows: 'worried', mouth: 'grit', mess: true, look: [0, .2]},
  arms: (f) => ({
    L: {w: f.at(-22, -48, 12), pole: f.dir(-1, .6, -.2), dir: norm3([.4, -1, .1]), palm: f.dir(1, 0, 0), hand: 'clutch', handZ: 10},
    R: {w: f.at(20, -50, 12), pole: f.dir(1, .6, -.2), dir: norm3([-.4, -1, .1]), palm: f.dir(-1, 0, 0), hand: 'clutch', handZ: 10},
  }), marks: [['sweat', 128, 78, 1, 20], ['sweat', 30, 96, .8, -20]]});
POSES.held = seated({headphones: true, head: {yaw: 24, roll: 8}, face: {eyes: 'shut', brows: 'soft', mouth: 'shh', blush: 1.1},
  arms: (f) => ({
    L: {w: f.at(-8, 30, 42), pole: [0, 1, -.6], dir: f.dir(.1, .25, 1), palm: [0, 1, 0], hand: 'rest'},
    R: {w: f.at(3, 7, 23), pole: f.dir(1, 1, -.3), dir: norm3([-.05, -1, .1]), palm: f.dir(-.5, 0, -1), hand: 'shh', handZ: 14, size: .88},
  }), marks: [['note', 132, 82], ['note', 146, 98]]});

/* Stand up: weight forward over the feet, hands pushing off the knees, hips just off the seat. */
{
  const yaw = 40, P = [84, 164, 0];
  const f0 = frame(P, P, yaw);
  const N = f0.at(0, -55, 32, P);
  const f = frame(P, N, yaw);
  const g = [P[0], 244, 0];
  POSES.standUp = {
    vb: '0 36 200 222',
    body: {pelvis: P, neck: N, yaw},
    head: {yaw: 30, pitch: -8, roll: -4},
    face: {eyes: 'open', lid: .3, brows: 'up', mouth: 'smirk', look: [.3, -.3]},
    arms: {
      L: {w: f0.at(-10, 18, 30, P), pole: f.dir(-.6, -.2, -1), dir: f.dir(0, .9, .5), palm: [0, 1, 0], hand: 'grip'},
      R: {w: f0.at(12, 18, 30, P), pole: f.dir(.6, -.2, -1), dir: f.dir(0, .9, .5), palm: [0, 1, 0], hand: 'grip'},
    },
    legs: {L: {a: f0.at(-9, 0, 20, g), pole: f.dir(0, -.4, 1)}, R: {a: f0.at(10, 0, 18, g), pole: f.dir(0, -.4, 1)}},
    chair: frame(P, P, yaw).at(0, 22, -16, P), chairYaw: yaw,
    marks: [['arc', 40, 120, -60, 1.1]],
  };
}

/* On a break: up, away from the desk, arms in a loose V. */
POSES.brk = {
  vb: '0 -10 200 270',
  body: {pelvis: [100, 146, 0], neck: [100, 84, 0], yaw: -10},
  head: {yaw: -6, roll: 6, pitch: -6},
  face: {eyes: 'happy', brows: 'up', mouth: 'grin'},
  arms: {
    L: {w: [56, 24, 6], pole: [-1, .4, -.4], dir: norm3([-.4, -1, .1]), palm: [.3, 0, 1], hand: 'open'},
    R: {w: [146, 26, 6], pole: [1, .4, -.4], dir: norm3([.4, -1, .1]), palm: [-.3, 0, 1], hand: 'open'},
  },
  legs: {L: {a: [89, 243, 2], foot: [-.4, 0, 1]}, R: {a: [113, 243, -2], foot: [.5, 0, 1]}},
  marks: [['sparkle', 40, 60, 1], ['sparkle', 164, 54, .8], ['sparkle', 150, 92, .6]],
};

/* ---------------- outfits ---------------- */
const OUTFITS = {
  noodle:  {name: 'Noodle', note: 'the default: coral hoodie, chinos, crop, the pasta scrunchie',
    skin: 'peach', hair: {style: 'crop', colour: '#4a2a1e'}, top: {style: 'hoodie', colour: '#ff7f66', string: '#fff2e0', aglet: '#ffc95c'},
    bottom: {style: 'trousers', colour: '#565ea6'}, shoes: {colour: '#fff8ee', sole: '#efe2d2', stripe: '#ff6f61'}, band: '#ffc95c'},
  monday:  {name: 'Monday', note: 'shirt, jeans, glasses, coils',
    skin: 'ebony', hair: {style: 'coils', colour: '#241410'}, top: {style: 'shirt', colour: '#9fd8ff'},
    bottom: {style: 'jeans', colour: '#3d5a8c'}, shoes: {colour: '#3a2a3a', sole: '#fff2e0'}, acc: ['glasses'], band: '#ffc95c'},
  stripes: {name: 'Stripes', note: 'striped knit, skirt, long hair',
    skin: 'rice', build: 'soft', hair: {style: 'long', colour: '#a5482c'}, top: {style: 'knit', colour: '#fff2e0', stripe: '#3f6fd1'},
    bottom: {style: 'skirt', colour: '#3a3350'}, socks: '#ff6f61', shoes: {colour: '#2e2433', sole: '#fff2e0'}, band: '#ffc95c'},
  summer:  {name: 'Summer', note: 'tee, shorts, cap',
    skin: 'bronze', build: 'broad', hair: {style: 'cap', colour: '#2a1a14', cap: '#7ef0c4'}, top: {style: 'tee', colour: '#ffffff'},
    bottom: {style: 'shorts', colour: '#e8b45a'}, socks: '#fff8ee', shoes: {colour: '#ff6f61', sole: '#fff8ee'}, band: '#ffc95c'},
  hijab:   {name: 'Hijab', note: 'hijab, long dress',
    skin: 'honey', hair: {style: 'hijab', colour: '#7a5cc8'}, top: {style: 'dress', colour: '#2f8f7a', sleeve: 1.95},
    socks: '#2a2030', shoes: {colour: '#fff2e0', sole: '#d9c8b8'}, band: '#ffc95c'},
  cosy:    {name: 'Cosy', note: 'knit, trousers, bald',
    skin: 'umber', build: 'broad', hair: {style: 'bald', colour: '#1c0e0a'}, top: {style: 'knit', colour: '#7ef0c4', stripe: '#2b6a58'},
    bottom: {style: 'trousers', colour: '#c9925c'}, shoes: {colour: '#fff8ee', sole: '#2a2030'}, band: '#ffc95c'},
};

const DATA = {OUTFITS, frame};
if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
root.DeskMateData = DATA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
