// story.js: WHAT MOVES, WHEN AND HOW MUCH. How it looks is in world.glsl.
// start() plans the film once. It returns pose(t): every number of the picture at second t, always the same for the same t.
// Each name in pose() arrives in world.glsl with a "u" in front (glow -> uGlow). cam, look and feet also go to motion.json.
//
// The example: the last light of the forest goes out in front of Pip. A drop falls from his leaf, and the night wakes up.
// Up is y. The flower stands at 0,0. Pip is 1.3 tall. A head space is: x = his left, y = up, z = where the face points.

export const fps = 24, length = 8;

export function start(ground, words) {
  // 1. TIME: put every action on its word. Without a voice, the second number is used.
  const fades = word(words, "fades", 2.75), drop = word(words, "drop", 4.75), hit = drop + .3, wakes = word(words, "wakes", 6.15);

  // 2. FEET: when a foot lifts, when it lands, how far along the path. Left and right take turns. No two steps are the same.
  const walked = walk({ from: [-2.65, -1.32], to: [-.88, -.32], width: .17, ground, steps: [
    [-.18, .08, .20], [.11, .37, .47], [.40, .68, .72], [.71, .97, 1.00], [1.00, 1.29, 1.24], [1.32, 1.60, 1.50],
    [1.64, 1.96, 1.72], [2.02, 2.36, 1.87], [2.44, 2.80, 1.90],
    [hit + .16, hit + .40, 1.76], [hit + .50, hit + .80, 1.79]] });              // the light surprises him: two small steps back

  // 3. THE LAMP
  const flower = [0, ground(0, 0) + .44, 0], weak = t => .55 + .45 * noise(t * 7) * noise(t * 2.3 + 5);
  const glow = t => mix(t, [[0, 1.0], [1.2, .85], [fades, .38], [fades + .9, .05], [hit, .05], [hit + .10, 1.5], [hit + .8, 1]]) * (t < hit ? weak(t) : 1);
  const expose = t => mix(t, [[0, 1.35], [fades, 1.35], [fades + 1.2, 1.75], [hit, 1.7], [hit + .5, 1]]);   // the eye gets used to the dark, and to the light
  const bloom = t => mix(t, [[0, .62], [1.2, .5], [fades, .2], [fades + 1, 0], [hit, 0], [hit + .9, 1]]);
  const lamp = t => [flower[0], flower[1] + .07 + .05 * bloom(t), 0];

  // 4. PIP: the eyes go first, the head comes later, the body after that, and the leaf last.
  const interest = t => mix(t, [[0, [-.4, .55, .1]], [fades - .2, [0, .5, 0]], [drop, [0, .5, 0]], [hit + .1, [0, .56, 0]], [wakes + .25, [0, .56, 0]], [wakes + .5, [1.2, 2.1, 1.0]]]);
  const headAim = late(interest, .13, .22), bodyAim = late(interest, .30, .5);
  const lean = late(t => mix(t, [[0, .13], [2.3, .15], [2.75, .0], [fades + .6, .05], [fades + 1.7, .24], [hit, .24], [hit + .22, -.08], [hit + 1, .12], [wakes + .7, .02]]), 0, .1);
  const nod = t => mix(t, [[0, 0], [fades + .5, 0], [fades + 1.5, .02], [hit, .02], [hit + .2, -.10], [hit + .9, .04]]);
  const face = t => mix(t, [                                                      // open, sad, happy, bright
    [0, [.82, .15, 0, .5]], [fades + .1, [.8, .2, 0, .5]], [fades + .3, [1, .25, 0, .4]], [fades + .8, [.95, .5, 0, .25]], [fades + 1.5, [.62, 1, 0, .12]],
    [hit, [.60, 1, 0, .12]], [hit + .14, [1.08, .1, 0, 1]], [hit + .8, [1.05, 0, .15, 1]], [hit + 1.3, [1, 0, .7, .9]], [length, [1, 0, .85, 1]]]);
  const blink = t => [1.15, fades + 1.05, wakes + .42].reduce((o, b) => o * (1 - bump((t - b) / .055)), 1);
  const hands = late(t => mix(t, [                                                // his left hand in body space, the right one is the mirror
    [0, [.21, .06, .05]], [fades + .5, [.21, .06, .05]], [fades + 1.4, [.055, .17, .20]], [hit, [.055, .17, .20]], [hit + .3, [.25, .24, .14]], [wakes, [.22, .20, .17]], [wakes + .9, [.27, .33, .10]]]), .08, .12);
  const hips = t => { const m = walked.middle(t); return [m[0], m[1] + .245, m[2]]; };

  const body = t => {
    const p = hips(t), a = bodyAim(t), turn = walked.turn + .35 * near(Math.atan2(a[0] - p[0], a[2] - p[2]) - walked.turn);
    return { p, turn, M: turned(turn, lean(t), -.13 * walked.sway(t)) };
  };
  const head = t => {
    const b = body(t), p = plus(b.p, times(b.M, [0, .315, 0])), a = headAim(t), d = [a[0] - p[0], a[1] - p[1] - .3, a[2] - p[2]];
    const M = turned(b.turn + .8 * near(Math.atan2(d[0], d[2]) - b.turn), .55 * Math.atan2(-d[1], Math.hypot(d[0], d[2])) + nod(t), .10 * walked.sway(t - .1) + .10 * mix(t, [[fades + .7, 0], [fades + 1.7, 1], [hit, 1], [hit + .3, -.3], [wakes + .4, -.3], [wakes + 1.1, -.9]]));
    return { p, M, tilt: .55 * Math.atan2(-d[1], Math.hypot(d[0], d[2])) + nod(t) };
  };
  // The leaf hangs with its own weight. The drop pulls it down, and when the drop is gone it jumps up.
  const hang = swing(t => 1.72 + .28 * mix(t, [[fades, 0], [drop - .1, 1], [drop + .02, 1], [drop + .06, 0]]) - .5 * mix(t, [[hit, 0], [hit + .3, 1]]) - .75 * head(t).tilt + .5 * walked.drop(t), 1.7, .2, length);
  const side = swing(t => -.5 * walked.sway(t), 1.5, .2, length);
  const leaf = t => { const a = hang(t), b = [0, .74 + .34 * Math.cos(a * .32), -.03 + .34 * Math.sin(a * .32)]; return { b, c: [side(t) * .12, b[1] + .60 * Math.cos(a), b[2] + .60 * Math.sin(a)] }; };
  const tip = t => { const h = head(t); return plus(h.p, times(h.M, leaf(t).c)); };
  const from = tip(drop), water = t => {
    const s = t - drop, r = .034 * ease(t, fades + .3, drop - .2);
    if (s < 0) return [...plus(tip(t), [0, -r, 0]), r];
    const k = Math.min(s / .3, 1), top = lamp(hit)[1] + .05; return [from[0] * (1 - k), from[1] + (top - from[1]) * k * k, from[2] * (1 - k), k < 1 ? .034 : 0];
  };

  // 5. CAMERA: one move, no cuts. Time, angle around the flower, distance, height, the point it looks at (x, y, z), lens.
  const table = path([
    [0.0, 14, 5.1, .62, -1.65, .93, -.25, 2.5],                                   // small and alone, he hurries to the light
    [1.4, 21, 4.4, .60, -1.15, .87, -.15, 2.6],
    [2.8, 30, 3.5, .60, -.62, .82, -.05, 2.8],                                    // the light dies between him and us
    [4.4, 35, 2.45, .60, -.54, .82, -.1, 2.9],                                    // close: his face is the story
    [5.8, 38, 2.30, .62, -.52, .89, -.1, 2.7],
    [6.8, 36, 3.0, .74, -.35, .86, -.1, 2.8],
    [8.0, 32, 4.5, .95, -.05, 1.0, -.3, 2.5]]);                                  // wide: the others wake up
  const hand = (t, k) => .006 * (noise(t * .7 + k) - .5);                          // somebody holds the camera
  const camera = t => {
    const [a, d, h] = table(t), s = table(t + .15), r = a * Math.PI / 180;         // the look point arrives a little first
    return { cam: [-.35 + d * Math.sin(r) + hand(t, 1), h + hand(t, 20), d * Math.cos(r)], look: [s[3] + hand(t, 40), s[4] + hand(t, 60), s[5]], lens: s[6] };
  };

  return function pose(t) {
    const b = body(t), h = head(t), c = camera(t), l = leaf(t), f = face(t), hold = hands(t), step = [walked.foot(0, t), walked.foot(1, t)];
    const arm = (s, k) => plus(b.p, times(b.M, [s * hold[0], hold[1], hold[2] - s * .5 * walked.sway(t - .12) * .13 * ease(t, 2.7, 2.2)]));
    const eye = plus(h.p, times(h.M, [0, .30, .285])), at = interest(t), see = back(h.M, [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]]);
    return {
      ...c, blur: .030, focus: Math.hypot(...eye.map((x, i) => x - c.cam[i])) - .05, time: t,
      glow: glow(t), expose: expose(t), bloom: bloom(t), light: lamp(t), wake: ease(t, wakes, wakes + 1.7),
      bodyPos: b.p, body: b.M, headPos: h.p, head: h.M, leafB: l.b, leafC: l.c, drop: water(t),
      face: [f[0] * blink(t), f[1], f[2], f[3]], gaze: [clamp(Math.atan2(see[0], see[2]), -.55, .55), clamp(Math.atan2(see[1], Math.hypot(see[0], see[2])), -.38, .38)],
      footL: step[0].p, footR: step[1].p, footLTurn: turned(walked.turn, step[0].roll, 0), footRTurn: turned(walked.turn, step[1].roll, 0), handL: arm(1, 0), handR: arm(-1, 1),
      feet: step.map(({ down, p }) => ({ down, p })),
    };
  };
}

// ---------- tools you can keep ----------
const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);
const near = a => Math.atan2(Math.sin(a), Math.cos(a));                            // an angle as the short way around
const bump = x => Math.exp(-x * x);
const noise = x => { const i = Math.floor(x), h = k => { const s = Math.sin(k * 127.1) * 43758.5453; return s - Math.floor(s); }, f = x - i; return h(i) + (h(i + 1) - h(i)) * f * f * (3 - 2 * f); };
const plus = (a, b) => a.map((x, i) => x + b[i]);

// 0 before a, 1 after b, soft at both ends. With b before a it goes from 1 to 0.
function ease(t, a, b) { const x = clamp((t - a) / (b - a)); return x * x * x * (x * (6 * x - 15) + 10); }

// A value from a list of [time, value]. It rests on every value. The value can be a number or a list of numbers.
function mix(t, list) {
  const one = get => list.slice(1).reduce((v, k, i) => v + (get(k[1]) - get(list[i][1])) * ease(t, list[i][0], k[0]), get(list[0][1]));
  return Array.isArray(list[0][1]) ? list[0][1].map((_, i) => one(v => v[i])) : one(v => v);
}

// The time when a word starts, from voice.words.json. Write the word in small letters. Without a voice you get the other number.
function word(words, name, otherwise) {
  if (!words.length) return otherwise;
  const found = words.find(w => w.w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "") == name);
  if (!found) throw Error(`The voice never says "${name}"`);
  return found.s;
}

// Follow-through: the same movement, some time later, and softer. Give the head .1, the body .3.
function late(move, delay, soft) {
  return t => {
    const all = [-.75, -.45, -.15, .15, .45, .75].map(k => [move(t - delay + k * soft), 1 - Math.abs(k)]), sum = all.reduce((s, a) => s + a[1], 0);
    return Array.isArray(all[0][0]) ? all[0][0].map((_, i) => all.reduce((s, [v, w]) => s + v[i] * w, 0) / sum) : all.reduce((s, [v, w]) => s + v * w, 0) / sum;
  };
}

// Something that hangs: it follows with its own weight, goes too far, and comes back. speed = swings per second, brake = 0 (never stops) to 1.
function swing(move, speed, brake, seconds) {
  const step = 1 / 240, w = speed * 2 * Math.PI, saved = []; let x = move(0), v = 0;
  for (let i = 0; i <= (seconds + 1) / step; i++) { saved.push(x); v += (w * w * (move(i * step) - x) - 2 * brake * w * v) * step; x += v * step; }
  return t => { const i = clamp(t / step, 0, saved.length - 2), k = Math.floor(i); return saved[k] + (saved[k + 1] - saved[k]) * (i - k); };
}

// One smooth line through every row of a table [time, a, b, c...]. It starts and stops slowly.
function path(rows) {
  const speed = (i, c) => i == 0 || i == rows.length - 1 ? 0 : (rows[i + 1][c] - rows[i - 1][c]) / (rows[i + 1][0] - rows[i - 1][0]);
  return t => {
    t = clamp(t, rows[0][0], rows.at(-1)[0]); const i = Math.max(rows.findIndex(r => r[0] >= t), 1) - 1, a = rows[i], b = rows[i + 1], d = b[0] - a[0], k = (t - a[0]) / d;
    return a.slice(1).map((_, c) => { c++; return a[c] * (1 + 2 * k) * (1 - k) ** 2 + speed(i, c) * d * k * (1 - k) ** 2 + b[c] * k * k * (3 - 2 * k) - speed(i + 1, c) * d * k * k * (1 - k); });
  };
}

// Footsteps on a straight line. steps: [lift, land, how far along the line], left and right take turns.
// The planted foot is locked: its ball never moves, only the heel lifts. The hips follow the feet, never the other way.
function walk({ from, to, width, ground, steps }) {
  const dx = to[0] - from[0], dz = to[1] - from[1], L = Math.hypot(dx, dz), turn = Math.atan2(dx, dz), all = [[], []];
  const spot = (along, k) => { const s = k ? -.5 : .5, x = from[0] + dx / L * along + dz / L * width * s, z = from[1] + dz / L * along - dx / L * width * s; return [x, ground(x, z) + .012, z]; };
  steps.forEach(([lift, land, along], i) => all[i % 2].push({ lift, land, p: spot(along, i % 2) }));
  const foot = (k, t) => {
    let p = spot(0, k), roll = 0;
    for (const s of all[k]) {
      if (t >= s.land) { p = s.p; continue; }
      roll = .75 * ease(t, s.lift - .12, s.lift);                                  // the heel lifts before the foot leaves
      if (t <= s.lift) break;
      const x = (t - s.lift) / (s.land - s.lift), k = ease(x, 0, 1), up = Math.sin(Math.PI * x) * (.05 + .16 * Math.hypot(s.p[0] - p[0], s.p[2] - p[2]));
      return { down: false, roll: .75 * (1 - ease(x, 0, .6)) - .35 * ease(x, .4, .75) * (1 - ease(x, .85, 1)), p: [p[0] + (s.p[0] - p[0]) * k, p[1] + (s.p[1] - p[1]) * k + up, p[2] + (s.p[2] - p[2]) * k] };
    }
    return { down: true, roll, p };
  };
  const beat = (t, at) => steps.reduce((s, [lift, land], i) => s + at(lift, land, i), 0);
  const drop = t => beat(t, (lift, land) => bump((t - land - .1) / .09));          // lowest .1 seconds after a foot lands
  const sway = t => beat(t, (lift, land, i) => (i % 2 ? 1 : -1) * bump((t - (lift + land) / 2) / .15));   // over the foot that stands
  const both = late(t => { const a = foot(0, t), b = foot(1, t); return [0, 1, 2].map(i => i == 1 ? Math.min(a.p[1], b.p[1]) : (a.p[i] + b.p[i]) / 2); }, 0, .3);
  return { foot, turn, sway, drop, middle: t => { const m = both(t), s = .035 * sway(t); return [m[0] + dz / L * s, m[1] - .03 * drop(t), m[2] - dx / L * s]; } };
}

// Turn, lean forward, roll to the side -> three directions (his left, up, front). times: from his space to the world. back: from the world to his space.
function turned(turn, lean, roll) {
  const [a, b, c, d, e, f] = [Math.sin(turn), Math.cos(turn), Math.sin(lean), Math.cos(lean), Math.sin(roll), Math.cos(roll)];
  return [b * f + a * c * e, d * e, -a * f + b * c * e, -b * e + a * c * f, d * f, a * e + b * c * f, a * d, -c, b * d];
}
const times = (M, v) => [0, 1, 2].map(i => M[i] * v[0] + M[i + 3] * v[1] + M[i + 6] * v[2]);
const back = (M, v) => [0, 3, 6].map(i => M[i] * v[0] + M[i + 1] * v[1] + M[i + 2] * v[2]);
