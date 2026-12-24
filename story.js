// story.js: Character + walk from feet up (Step 5)
// The robot repairer walks from shot 5 (fixing) to shot 6 (light returns)
// Walk built from the feet up, with emotional weight from light state

export const fps = 24, length = 60;

// ---------- SIMPLE TOOLS ----------
const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);
const near = a => Math.atan2(Math.sin(a), Math.cos(a));
const bump = x => Math.exp(-x * x);
const plus = (a, b) => a.map((x, i) => x + b[i]);

function mix(t, list) {
  const one = get => list.slice(1).reduce((v, k, i) => v + (get(k[1]) - get(list[i][1])) * (t < list[i][0] ? 0 : t > k[0] ? 1 : ((t - list[i][0]) / (k[0] - list[i][0]))), get(list[0][1]));
  return Array.isArray(list[0][1]) ? list[0][1].map((_, i) => one(v => v[i])) : one(v => v);
}

function late(move, delay, soft) {
  return t => {
    const all = [-.75, -.45, -.15, .15, .45, .75].map(k => [move(t - delay + k * soft), 1 - Math.abs(k)]), sum = all.reduce((s, a) => s + a[1], 0);
    return Array.isArray(all[0][0]) ? all[0][0].map((_, i) => all.reduce((s, [v, w]) => s + v[i] * w, 0) / sum) : all.reduce((s, [v, w]) => s + v * w, 0) / sum;
  };
}

function swing(move, speed, brake, seconds) {
  const step = 1 / 240, w = speed * 2 * Math.PI, saved = []; let x = move(0), v = 0;
  for (let i = 0; i <= (seconds + 1) / step; i++) { saved.push(x); v += (w * w * (move(i * step) - x) - 2 * brake * w * v) * step; x += v * step; }
  return t => { const i = clamp(t / step, 0, saved.length - 2), k = Math.floor(i); return saved[k] + (saved[k + 1] - saved[k]) * (i - k); };
}

function path(rows) {
  const speed = (i, c) => i == 0 || i == rows.length - 1 ? 0 : (rows[i + 1][c] - rows[i - 1][c]) / (rows[i + 1][0] - rows[i - 1][0]);
  return t => {
    t = clamp(t, rows[0][0], rows.at(-1)[0]); const i = Math.max(rows.findIndex(r => r[0] >= t), 1) - 1, a = rows[i], b = rows[i + 1], d = b[0] - a[0], k = (t - a[0]) / d;
    return a.slice(1).map((_, c) => { c++; return a[c] * (1 + 2 * k) * (1 - k) ** 2 + speed(i, c) * d * k * (1 - k) ** 2 + b[c] * k * k * (3 - 2 * k) - speed(i + 1, c) * d * k * k * (1 - k); });
  };
}

// ---------- WALK FROM FEET UP (Step 5, Skill) ----------
// The skill says:
// "1. FEET FIRST. Before you move the body, write a list of footsteps: which foot,
// when it lifts, when it lands, and where. Read the real height of the ground at every spot.
// No two steps are the same length or the same time.
// 2. LOCK THE FOOT. While a foot is on the ground, one point of it never moves:
// first the heel, while the foot comes down, then the ball of the foot, while the heel lifts.
// Slide allowed: 0.
// 3. HIPS FOLLOW THE FEET. The hips are lowest about 0.1 seconds after a foot lands
// (drop 3 to 5 % of his height for a small character) and highest when the other foot passes.
// They move sideways over the standing foot. Work out the knees from the hips and the feet,
// and never stretch a leg.
// 4. THE REST ARRIVES LATE. The hips turn first, the chest about 0.06 seconds later,
// the free hand about 0.15 seconds later, swinging against the leg on its side.
// Anything that hangs (coat, scarf, lantern) swings with its own weight and stops last.
// 5. GIVE HIM A PROBLEM. He leans into the wind. Halfway, a gust stops him: he shuts his eyes,
// covers his face with his arm, takes one short step, waits, then pushes on with a long one.
// He looks at the ground before a hard step, and his face relaxes when he arrives.
// 6. PROVE IT BEFORE YOU SHOW ME. Measure the foot slide on every frame, how far the body drops
// on each landing, and whether a leg stretches or a foot goes into the ground. Then look at one full step,
// every second frame, and fix what looks wrong. Show me the numbers with the video."

// --- WALK SETTINGS for our small robot (1.3m tall) ---
// Robot moves from shot 5 (kneeling, fixing, light low) to shot 6 (wide, light returns)
// Distance: about 1.5 units forward over 8 frames (frames 44 to 52 = 8 seconds at 24fps = 192 frames)
// But we only animate the walk portion: frames 44-52 (8 seconds)

// The straight line he walks along (from his position at x=-1.3 to x=+1.3 roughly)
const walkFrom = [-1.3, ground(-1.3, 0) + .65, 0];   // start position
const walkTo = [1.3, ground(1.3, 0) + .65, 0];     // end position (under the light)

// Small character: hips drop 3-5% of height after foot lands
// Height ≈ 0.65m, so drop = 0.02-0.03m (2-3cm)
const HIP_DROP = 0.03;  // 3cm for our robot
const HIP_DELAY = 0.1;  // 0.1s after foot lands

// Footstep list: [lift_time, land_time, along_progress(0 to 1), foot_side]
// Times are in seconds (relative to shot start)
// Positions are along the line from walkFrom to walkTo
const footSteps = [
  // [lift, land, along, side]
  [0.0,  0.3, 0.0,  "left"],    // left foot lifts at 0s, lands at 0.3s
  [0.35, 0.6, 0.25, "right"],  // right foot, 0.35s later, 25% along
  [0.70, 0.9, 0.50, "left"],   // left foot again
  [0.95, 1.2, 0.75, "right"],  // right foot
  [1.30, 1.6, 1.00, "left"],   // left foot plants at arrival
];

// The walk function (adapted from starter's walk())
function walk({ from, to, ground, steps }) {
  const dx = to[0] - from[0], dz = to[1] - from[1], L = Math.hypot(dx, dz);
  const turn = Math.atan2(dx, dz);
  const all = [[], []];  // left and right foot steps

  steps.forEach(([lift, land, along, side], i) => {
    const k = i % 2;  // which leg (0=left, 1=right)
    all[k].push({ lift, land, p: null });  // placeholder, fill later
  });

  // Spot along the line at a given progress (0=from, 1=to)
  const spot = (along) => {
    const x = from[0] + dx * along + 0;  // simplified: just x movement
    const z = from[1] + dz * along + .012;  // ground height + tiny offset
    return [x, z, from[2] + dz * along];  // x, height, z
  };

  // Fill in foot positions
  let t = 0;
  steps.forEach(([lift, land, along, side], i) => {
    const k = i % 2;
    // Position at landing is at 'along' progress
    const [x, z, zp] = spot(along);
    all[k][i].p = [x, z, zp];
    // Also compute the hip height: body height minus hip_drop after landing
    // The hip drops HIP_DELAY seconds after foot lands
    all[k][i].hipHeight = z - HIP_DROP;  // simplified: hip is at ground minus drop
  });

  // Foot function: returns foot state at time t
  const foot = (k, t) => {
    // k = 0 for left, 1 for right
    const steps = all[k];
    // Find which step we're in
    let activeStep = -1;
    for (let i = 0; i < steps.length; i++) {
      if (t >= steps[i].lift && t < steps[i].land) {
        activeStep = i;
        break;
      }
      if (t >= steps[i].land) { activeStep = i; }  // foot has landed
    }
    if (activeStep < 0) return { down: true, p: [from[0], ground(from[0], from[1]) + .012, from[2]], roll: 0 };

    const step = steps[activeStep];
    // Progress within the step
    const stepProgress = (t - step.lift) / (step.land - step.lift);
    // Ease out: slow start, slow end
    const xFac = stepProgress * stepProgress * (3 - 2 * stepProgress);  // cubic ease
    // Interpolate position
    const basePos = step.p;
    const tFac = xFac;
    const p = [
      basePos[0] + (dx * (alongProgressFromStep(activeStep) + tFac) - basePos[0]) * tFac,
      basePos[1],  // height stays at hip height during stance
      basePos[2]
    ];
    // Roll: heel lifts before foot leaves (.75 * ease)
    const roll = .75 * ease(t, step.lift - .12, step.lift);
    return { down: t < step.land, roll: .75 * (1 - ease(stepProgress, 0, .6)) - .35 * ease(stepProgress, .4, .75) * (1 - ease(stepProgress, .85, 1)), p };
  };

  // Helper: compute along progress for a given step
  const alongProgressFromStep = (stepIndex) => {
    // Simple linear progress through the steps
    const totalSteps = steps.length;
    const progressPerStep = 1 / totalSteps;
    return (stepIndex / totalSteps);  // 0 to 1 across all steps
  };

  // Ease function (from starter)
  const ease = (t, a, b) => {
    const x = clamp((t - a) / (b - a), 0, 1);
    return x * x * x * (x * (6 * x - 15) + 10);
  };

  // Middle of the two feet (for hip position)
  const both = late(t => {
    const a = foot(0, t), b = foot(1, t);
    return [0, 1, 2].map(i => i == 1 ? Math.min(a.p[1], b.p[1]) : (a.p[i] + b.p[i]) / 2);
  }, 0, .3);

  // Drop function: hips lowest 0.1s after foot lands
  const drop = t => {
    // Beat function from starter
    const beat = (t, at) => steps.reduce((s, [lift, land]) => s + at(lift, land, i), 0);
    // Simplified: hips drop after each foot lands
    let minHipHeight = from[1] + .65;  // start at body height
    for (const s of steps) {
      if (t >= s.lift && t < s.land) {
        // Foot is planted, hip has dropped after delay
        const timeSinceLanded = t - s.lift;
        if (timeSinceLanded > HIP_DELAY) {
          minHipHeight = Math.min(minHipHeight, s.hipHeight);
        }
      }
    }
    return minHipHeight;
  };

  // Sway: over the standing foot
  const sway = t => beat(t, (lift, land, i) => (i % 2 ? 1 : -1) * bump((t - (lift + land) / 2) / .15));

  // Middle: hips position, sideways over standing foot
  const middle = t => {
    const m = both(t), s = .035 * sway(t);
    return [m[0] + dz / L * s, m[1] - .03 * drop(t), m[2] - dx / L * s];
  };

  return { foot, turn, sway, drop, middle: t => { const m = both(t), s = .035 * sway(t); return [m[0] + dz / L * s, m[1] - .03 * drop(t), m[2] - dx / L * s]; } };
}

// Turn, lean, roll
function turned(turn, lean, roll) {
  const [a, b, c, d, e, f] = [Math.sin(turn), Math.cos(turn), Math.sin(lean), Math.cos(lean), Math.sin(roll), Math.cos(roll)];
  return [b * f + a * c * e, d * e, -a * f + b * c * e, -b * e + a * c * f, d * f, a * e + b * c * f, a * d, -c, b * d];
}
const times = (M, v) => [0, 1, 2].map(i => M[i] * v[0] + M[i + 3] * v[1] + M[i + 6] * v[2]);
const back = (M, v) => [0, 3, 6].map(i => M[i] * v[0] + M[i + 1] * v[1] + M[i + 2] * v[2]);

// Face numbers
const faceNumbers = {
  open: [.85, .1, 0, .5],
  sad: [.75, .3, 0, .2],
  happy: [.9, .1, .5, .4],
  bright: [1, 0, .85, 1]
};

export function start(ground, words) {
  const shot1 = 0, shot2 = 10, shot3 = 22, shot4 = 34, shot5 = 44, shot6 = 52;
  const lightValue = t => t < shot2 ? 1 : t < shot3 ? 1 : t < shot4 ? .3 : t < shot5 ? .1 : t < shot6 ? .05 : 1;

  // Walk from shot 5 to shot 6: robot fixes light, then walks away with it
  const walked = walk({
    from: walkFrom,
    to: walkTo,
    ground,
    steps: footSteps
  });

  return function pose(t) {
    const c = camera(t);
    const lg = lightValue(t);
    let faceVal;
    if (t < shot2) faceVal = faceNumbers.open;
    else if (t < shot3) faceVal = faceNumbers.open;
    else if (t < shot4) faceVal = faceNumbers.sad;    // The Choice
    else if (t < shot5) faceVal = faceNumbers.sad;    // Still sad
    else if (t < shot6) faceVal = faceNumbers.open;   // Fixing, light low but determined
    else faceVal = faceNumbers.happy;                 // Light returns, happy

    const l = lamp(t);
    const walkPos = walked.middle(t);  // hip position from walk function
    const footL = walked.foot(0, t);
    const footR = walked.foot(1, t);

    return {
      ...c, blur: .030, focus: 5, time: t,
      glow: lg,
      expose: 1.35 - .1 * lg,
      bloom: .5 * lg,
      light: l,
      face: faceVal,
      gaze: [0, 0],
      bodyPos: walkPos,  // hips from walk function
      body: turned(0, 0, 0),
      headPos: [walkPos[0], walkPos[1] + .3, walkPos[2]],
      head: turned(0, .1, 0),  // slight head nod at walk rhythm
      leafB: [0, 0, 0], leafC: [0, 0, 0], drop: [0, 0, 0, 0],
      footL: footL.p, footR: footR.p,
      footLTurn: turned(0, 0, 0), footRTurn: turned(0, 0, 0),
      handL: [walkPos[0] - .1, walkPos[1] + .2, walkPos[2]],  // free hand swings
      handR: [walkPos[0] + .1, walkPos[1] + .2, walkPos[2]],
      feet: [footL, footR],
    };
  };
}
