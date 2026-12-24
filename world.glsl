// world.glsl: HOW THINGS LOOK. Nothing in here decides when something moves: story.js does.
// The camera in index.html calls six things from this file. Keep their names, replace everything inside:
//   ground(xz)       height of the ground. story.js reads it too, so feet always stand on it
//   map(p)           distance to the nearest thing, and which thing it is
//   material(p,n,id) colour, wetness and light of that thing
//   sky(d)           the cold light from far away, and the colour of the fog
//   lampColor()      the one warm light. Its place is uLight
//   sparks(o,d,t)    small lights in the air
// It also uses hash(), struct Mat and gShadow (true while it asks "does the lamp reach this point?").
// Every number that story.js returns in pose() arrives here as a uniform with a "u" in front: glow -> uGlow.

uniform float uTime, uGlow, uBloom, uWake;
uniform vec3 uLight, uBodyPos, uHeadPos, uFootL, uFootR, uHandL, uHandR, uLeafB, uLeafC;
uniform mat3 uBody, uHead, uFootLTurn, uFootRTurn;
uniform vec4 uDrop, uFace;      // uFace = open, sad, happy, bright
uniform vec2 uGaze;             // where he looks: left-right, up-down, in radians

const float FOG = .085;
const vec3 WARM = vec3(1., .50, .16), COLD = vec3(.16, .30, .46);
const float MOSS = 1., WATER = 2., STONE = 3., BARK = 4., CAP = 5., STALK = 6., GRASS = 7., PETAL = 8., STEM = 9., SEED = 10.,
            SKIN = 11., EYE = 12., COAT = 13., LEAF = 14., ROOT = 15., DROP = 16.;

// ---------- small tools ----------
float hash(ivec3 q) { uint n = uint(q.x) * 1597334677u ^ uint(q.y) * 3812015801u ^ uint(q.z) * 2798796415u; n = (n ^ (n >> 15)) * 2246822519u; n ^= n >> 13; return float(n >> 8) / 16777216.; }
float hash(vec2 c) { return hash(ivec3(c, 7)); }
float noise(vec2 p) {
  ivec3 i = ivec3(floor(p), 3); vec2 f = fract(p); f *= f * (3. - 2. * f); ivec2 e = ivec2(1, 0);
  return mix(mix(hash(i), hash(i + e.xyy), f.x), mix(hash(i + e.yxy), hash(i + e.xxy), f.x), f.y);
}
float noise(vec3 p) {
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p); f *= f * (3. - 2. * f); ivec2 e = ivec2(1, 0);
  return mix(mix(mix(hash(i), hash(i + e.xyy), f.x), mix(hash(i + e.yxy), hash(i + e.xxy), f.x), f.y),
             mix(mix(hash(i + e.yyx), hash(i + e.xyx), f.x), mix(hash(i + e.yxx), hash(i + e.xxx), f.x), f.y), f.z);
}
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float ball(vec3 p, vec3 r) { float k = length(p / r); return k * (k - 1.) / length(p / (r * r)); }
float stick(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 q = p - a, d = b - a; float s = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * s) - mix(ra, rb, s); }
void add(inout vec2 r, float d, float id) { if (d < r.x) r = vec2(d, id); }

// Distance to a bent line a-b-c, and how far along it (0 to 1). Used for the leaf and the petals.
vec2 bend(vec2 p, vec2 a, vec2 b, vec2 c) {
  vec2 u = b - a, v = a - 2. * b + c, w = a - p; float s = 0., best = 1e9;
  for (int i = 0; i < 5; i++) { float k = float(i) / 4.; vec2 q = w + (2. * u + v * k) * k; float d = dot(q, q); if (d < best) best = d, s = k; }
  for (int i = 0; i < 2; i++) { vec2 q = w + (2. * u + v * s) * s, g = u + v * s; s = clamp(s - dot(q, g) / max(2. * dot(g, g) + dot(q, v), .002), 0., 1.); }
  return vec2(length(w + (2. * u + v * s) * s), s);
}

// ---------- the place: a forest floor at night, seen by somebody as small as a mushroom ----------
const float LEVEL = -.09;                                    // height of the water in the puddle
float ground(vec2 p) {
  float h = .05 * sin(p.x * 1.1 + .5) * cos(p.y * .9) + .03 * sin(p.x * 2.3 + p.y * 1.7);
  vec2 q = (p - vec2(.75, 1.15)) / vec2(1.0, .62); h -= .26 * exp(-dot(q, q) * 1.4);                 // the puddle
  return h + .5 * smoothstep(1.2, 6., -p.y) + .25 * smoothstep(1.8, 4., abs(p.x + .4));
}
const vec4 STONES[5] = vec4[](vec4(.95, .02, -.55, .34), vec4(1.55, -.02, .25, .24), vec4(-.15, -.10, .95, .17), vec4(.1, .0, -2.1, .42), vec4(.42, -.05, .55, .10));
const vec4 SHROOMS[5] = vec4[](vec4(.62, .82, -1.05, .30), vec4(.98, .50, -1.2, .19), vec4(.36, .40, -.92, .13), vec4(-2.15, .66, .95, .25), vec4(-1.85, .36, 1.2, .15));  // x, height, z, size
const vec3 TREES[7] = vec3[](vec3(-3.4, -4.6, .75), vec3(1.5, -6.2, .9), vec3(-.9, -8.5, .8), vec3(4.6, -4.4, .8), vec3(-6.5, -7.5, 1.1), vec3(4.4, -10., 1.1), vec3(-3.6, -12., 1.));

vec2 place(vec3 p) {
  float g = ground(p.xz), h = p.y - g; vec2 r = vec2(h, MOSS);
  if (h < .3) {
    r.x = h - .07 * noise(p.xz * 5.) * noise(p.xz * 13. + 9.) - .012 * noise(p.xz * 43.);
    // moss: one small sprout in every cell
    vec2 c = floor(p.xz / .055), f = p.xz - (c + .5) * .055; float k = hash(c), tall = (.022 + .05 * k * k) * smoothstep(-.10, 0., g - LEVEL - .03);
    f -= (vec2(k, hash(c + 40.)) - .5) * (.02 + .3 * max(h, 0.));
    add(r, max(length(f) - .011 * (1. - h / tall), h - tall) * .7, MOSS);
    add(r, p.y - LEVEL, WATER);
  }
  // long grass, never where he walks and never in front of the camera
  if (h < 1.) {
    vec2 c = floor(p.xz / .3), m = (c + .5) * .3, f = p.xz - m; float k = hash(c + 70.);
    float edge = .20 - max(abs(f.x), abs(f.y)), free = min(max(min(.55 * m.x - .55, -.9) - m.y, max(m.x - 2.4, -2.9 - m.x)), m.y + 6.);
    float tall = (.25 + .72 * k * k) * smoothstep(0., .5, free) * step(.58, noise(m * .9 + 3.) + .25 * smoothstep(2., 4., length(m))) * step(LEVEL + .04, ground(m));
    f -= (vec2(k, hash(c + 11.)) - .5) * .17 * (h * h / max(tall, .1) + .3) + .012 * h * sin(uTime * 1.3 + m.x * 3.);
    float a = k * 40.; f *= mat2(cos(a), sin(a), -sin(a), cos(a));
    if (tall > .1) add(r, max(length(f * vec2(1., 2.2)) - .024 * (1. - h / tall), h - tall) * .5, GRASS);
    if (free > -.3) r.x = min(r.x, edge);                    // stop at the border of the cell, a neighbour may stand there
  }
  for (int i = 0; i < 5; i++) {
    vec4 s = STONES[i]; vec3 q = p - s.xyz; float d = length(q) - s.w * 1.6;
    if (d < .2) { d = ball(q, s.w * vec3(1.2, .8, 1.)); d += s.w * (.22 * noise(q * 2.2 / s.w + s.x) - .16) + .012 * noise(q * 26.); d = max(d, 0.) + min(d, 0.); }
    add(r, d * .8, STONE);
    s = SHROOMS[i]; q = p - vec3(s.x, ground(s.xz), s.z); d = length(q - vec3(0, s.y, 0)) - s.w * 2.;
    if (length(q.xz) < s.w * 1.8) {
      float lean = .10 * sin(s.x * 9.) * q.y / s.y; q.x -= lean * s.y;
      add(r, stick(q, vec3(0, -.1, 0), vec3(0, s.y, 0), s.w * .30, s.w * .18) * .9, STALK);
      q.y -= s.y - s.w * .1; float cap = smax(ball(q, s.w * vec3(1., .72, 1.)), -(q.y + .25 * s.w - .5 * dot(q.xz, q.xz) / s.w * .5), .03 * s.w + .01);
      add(r, cap * .8, CAP);
    } else r.x = min(r.x, length(q.xz) - s.w * 1.5);
  }
  // a big root over the scene, and trees that disappear in the fog
  if (p.z > -1.2) { r.x = min(r.x, p.z + 1.7); return r; }      // nothing of the background is near: do not measure it
  vec2 b = bend(p.xy, vec2(-4.6, -.6), vec2(-1.3, 4.1), vec2(3.6, -.7)); float z = p.z + 2.7 + .5 * sin(b.y * 5.);
  float d = length(vec2(b.x, z)) - mix(.46, .24, b.y); if (d < .5) d += .10 * noise(vec3(b.y * 9., atan(z, p.y - 1.5) * 4., b.x * 3.)) + .03 * noise(p * vec3(9, 14, 14)) - .06;
  add(r, d * .75, BARK);
  for (int i = 0; i < 7; i++) {
    vec3 t = TREES[i]; vec2 q = p.xz - t.xy; float a = atan(q.y, q.x), e = exp(-max(p.y - .3, 0.) * 1.1);
    d = length(q) - t.z * (.62 + e * (.55 + .22 * sin(a * 5. + t.x))); if (d < .6) d += .14 * noise(vec3(a * 5., p.y * .8, t.x)) + .05 * noise(vec3(a * 16., p.y * 2.5, t.y)) - .09;
    add(r, d * .7, BARK);
    float s = i % 2 == 0 ? 1. : -1., y = 1.7 + fract(t.x * 3.7) * 1.2; vec3 b = p - vec3(t.x, y, t.y); b.y -= .25 * b.x * b.x * .5;      // one dead branch on every tree
    add(r, min(stick(b, vec3(0), vec3(s * 1.7, .35, .5), .17, .03), stick(b, vec3(s * .8, .17, .24), vec3(s * 1.2, 1.1, .3), .06, .015)) * .7, BARK);
  }
  return r;
}

// ---------- the lamp: a night flower. Petals are thin and shine themselves, so they do not block its light ----------
bool gShadow;
const float FLOWER = .44;
void flower(vec3 p, inout vec2 r) {
  vec3 q = p - vec3(0, uLight.y - FLOWER - .07, 0); float d = length(q - vec3(0, .3, 0)) - .5; if (gShadow) return; if (d > .25) { r.x = min(r.x, d); return; }
  add(r, stick(q, vec3(-.07, -.05, -.05), vec3(-.035, .2, -.02), .016, .013), STEM); add(r, stick(q, vec3(-.035, .2, -.02), vec3(0, FLOWER, 0), .013, .02), STEM);
  for (int i = 0; i < 2; i++) { float s = float(i) * 2. - 1.; vec3 l = q; l.xz = mat2(.8, .6 * s, -.6 * s, .8) * l.xz; vec2 b = bend(vec2(l.x * s, l.y), vec2(0, -.02), vec2(.10, .26), vec2(.30, .10)); add(r, (length(vec2(b.x, max(abs(l.z) - .06 * sin(3.1 * b.y), 0.))) - .005) * .8, STEM); }
  q.y -= FLOWER; float a = atan(q.z, q.x) + 1.2, w = 6.2832 / 6.;
  for (int k = 0; k < 2; k++) {                             // two rings of petals, the inner one opens less
    float o = uBloom * (1. - .45 * float(k)), t = a + w * .5 * float(k); t = (fract(t / w) - .5) * w; float R = length(q.xz);
    vec2 b = bend(vec2(R * cos(t), q.y), vec2(.012, -.01), mix(vec2(.12, .05), vec2(.15, .02), o), mix(vec2(.01, .24), vec2(.24, .17), o));
    float side = min(.075 * sin(3.0 * pow(b.y, .75)) + .006, R * .56);
    add(r, (length(vec2(b.x, max(abs(R * sin(t)) - side, 0.))) - .005) * .7, PETAL);
  }
  add(r, length(q - vec3(0, .06 + .03 * uBloom, 0)) - .036, SEED);
}

// ---------- Pip: a sprout in a leaf coat. No mouth, no fingers ----------
const vec3 EYEPOS = vec3(.175, .30, .285); const float EYESIZE = .135;
vec3 eyeSpace(vec3 q) { return vec3(abs(q.x), q.yz) - EYEPOS; }
float eyelid(vec3 e) {                                      // below 0 = the eye is visible here. This is where the four numbers of the face work
  float top = mix(-.12, .13, uFace.x) - (uFace.y + .16 - .12 * uFace.z) * (.55 * e.x + .012), low = -.14 + uFace.z * (.105 - 6. * e.x * e.x);
  return max(e.y - top, low - e.y);
}
void pip(vec3 p, inout vec2 r) {
  float d = length(p - uBodyPos - vec3(.1, .45, 0)) - 1.2; if (d > .2) { r.x = min(r.x, d); return; }
  vec3 q = (p - uHeadPos) * uHead;                          // head space: x = his left, y = up, z = where the face points
  float skin = smin(ball(q - vec3(0, .33, 0), vec3(.44, .36, .40)), stick(q, vec3(0, .55, -.03), vec3(0, .77, -.03), .07, .022), .16);
  vec3 e = eyeSpace(q); float lid = smax(length(e) - EYESIZE - .013, -eyelid(e), .014);
  skin = smin(skin, lid, .035);
  add(r, skin * .9, SKIN); add(r, length(e) - EYESIZE, EYE);
  vec2 b = bend(q.yz, vec2(.74, -.03), uLeafB.yz, uLeafC.yz); float x = q.x - uLeafC.x * b.y * b.y;
  float w = .15 * pow(max(sin(3.1416 * pow(b.y, .72)), 0.), .8);
  add(r, (length(vec2(b.x, max(abs(x) - w, 0.))) - mix(.018, .006, min(b.y * 3., 1.))) * .75, LEAF);

  q = (p - uBodyPos) * uBody; float a = atan(q.x, q.z), h = clamp((q.y + .10) / .42, 0., 1.);
  float fold = abs(fract(a * 7. / 6.2832) - .5) * 2.;       // seven leaves make the coat
  d = length(q.xz) - mix(.265, .11, pow(h, .7)) + .035 * fold * (1. - .8 * h) ; d = smax(d, max(-.10 + .06 * fold * fold - q.y, q.y - .33), .02);
  add(r, d * .8, COAT);
  vec3 s = uBodyPos + uBody * vec3(.12, .20, .02), t = uBodyPos + uBody * vec3(-.12, .20, .02);
  add(r, min(stick(p, s, uHandL, .036, .048), stick(p, t, uHandR, .036, .048)), ROOT);
  vec3 f = (p - uFootL) * uFootLTurn, k = (p - uFootR) * uFootRTurn; const vec3 off = vec3(0, .048, -.045), size = vec3(.078, .052, .115);
  float feet = min(ball(f - off, size), ball(k - off, size));
  s = uBodyPos + uBody * vec3(.085, -.02, 0); t = uBodyPos + uBody * vec3(-.085, -.02, 0);
  feet = smin(feet, min(stick(p, s, uFootL + uFootLTurn * vec3(0, .07, -.07), .055, .042), stick(p, t, uFootR + uFootRTurn * vec3(0, .07, -.07), .055, .042)), .04);
  add(r, feet, ROOT);
}

vec2 map(vec3 p) {
  vec2 r = place(p); flower(p, r); pip(p, r);
  vec3 q = p - uDrop.xyz; add(r, smin(length(q) - uDrop.w, length(q - vec3(0, uDrop.w * 1.1, 0)) - uDrop.w * .35, uDrop.w), DROP);
  return r;
}

// ---------- surfaces ----------
struct Mat { vec3 color; float rough, wet, thin; vec3 emit; vec3 n; };   // thin = how much light passes through (leaf, skin)
vec3 bump(vec3 n, vec3 p, float size, float amount) {
  p /= size; float k = noise(p); vec3 g = vec3(noise(p + vec3(.1, 0, 0)), noise(p + vec3(0, .1, 0)), noise(p + vec3(0, 0, .1))) - k;
  return normalize(n - amount * 10. * (g - n * dot(g, n)));
}
vec3 lampColor() { return WARM * uGlow * 6.; }

Mat material(vec3 p, vec3 n, float id) {
  Mat m = Mat(vec3(.2), .7, .04, 0., vec3(0), n); float k = noise(p * 3.), f = noise(p * 40.);
  if (id == MOSS) {
    float h = p.y - ground(p.xz); m.color = mix(vec3(.030, .022, .014), mix(vec3(.05, .10, .022), vec3(.15, .17, .035), k), smoothstep(.0, .055, h)) * (.6 + .8 * f);
    float shore = smoothstep(.09, .0, p.y - LEVEL); m.color *= 1. - .6 * shore; m.rough = mix(.75, .32, shore); m.thin = .35 * (1. - shore);
  } else if (id == WATER) {
    vec2 g = vec2(0); for (int i = 0; i < 2; i++) { vec2 c = vec2(1.15, .8) - vec2(.8, -.35) * float(i), v = p.xz - c; float l = length(v), a = fract(uTime * .45 + float(i) * .55) * 1.6; g += v / l * sin((l - a * .8) * 60.) * exp(-pow((l - a * .8) * 9., 2.)) * (1.6 - a) * .05; }
    m.color = vec3(.010, .012, .010); m.rough = .02; m.n = normalize(vec3(g.x, 1, g.y) + .012 * vec3(noise(p.xz * 6. + uTime * .4) - .5, 0, noise(p.zx * 6. - uTime * .3) - .5));
  } else if (id == STONE) {
    m.color = mix(vec3(.05, .055, .06), vec3(.13, .12, .11), noise(p * 7.)) * (.6 + .7 * f); m.n = bump(n, p, .05, .10); m.rough = mix(.3, .55, noise(p * 9.)); m.wet = .06;
    float moss = smoothstep(.55, .85, n.y + .45 * noise(p * 11.) - .15); m.color = mix(m.color, vec3(.07, .11, .025) * (.5 + f), moss); m.rough = mix(m.rough, .8, moss);
  } else if (id == BARK) {
    m.color = mix(vec3(.035, .026, .020), vec3(.11, .082, .06), noise(p * vec3(14, 4, 14))); m.n = bump(n, p, .05, .3); m.rough = .42; m.wet = .05;
    float moss = smoothstep(.35, .75, n.y + .5 * k); m.color = mix(m.color, vec3(.045, .08, .02) * (.5 + f), moss); m.rough = mix(m.rough, .85, moss);
  } else if (id == CAP) {
    float under = smoothstep(.0, -.3, n.y); m.color = mix(vec3(.15, .085, .085), vec3(.32, .20, .15), noise(p * 7.) * .6 + .4 * f);
    m.color = mix(m.color, vec3(.5, .36, .24), under); m.rough = mix(.16, .6, under); m.wet = .05; m.thin = .4; m.n = bump(n, p, .02, .08);
  } else if (id == STALK) { m.color = vec3(.46, .38, .28) * (.7 + .5 * noise(p * vec3(60, 6, 60))); m.thin = .35; }
  else if (id == GRASS) { m.color = mix(vec3(.05, .10, .025), vec3(.14, .17, .04), k); m.rough = .35; m.thin = .7; }
  else if (id == STEM) { m.color = vec3(.10, .17, .05); m.rough = .35; m.thin = .7; }
  else if (id == PETAL) {
    vec3 q = p - uLight; float up = clamp(length(q) / .24, 0., 1.), vein = .7 + .3 * sin(atan(q.z, q.x) * 48.) * up;
    m.color = vec3(.05, .02, .018); m.rough = .4;
    m.emit = mix(vec3(1., .60, .20), vec3(1., .17, .035), up) * vein * (uGlow + .01) * mix(5., 1.25, sqrt(up)) * (.6 + .4 * abs(n.y));
  } else if (id == SEED) { m.color = vec3(.5, .3, .1); m.emit = vec3(1., .66, .28) * (.06 + 9. * uGlow); }
  else if (id == SKIN || id == EYE) {
    vec3 q = (p - uHeadPos) * uHead, e = eyeSpace(q);
    if (id == SKIN) {
      float a = atan(q.x, q.z + .03), up = smoothstep(.36, .70, q.y + .05 * sin(a * 9.) + .05 * noise(vec2(a * 14., q.y * 3.)));
      m.color = mix(vec3(.74, .58, .40), vec3(.36, .10, .13), up) * (.86 + .2 * noise(vec2(a * 30., q.y * 5.)));
      m.color = mix(m.color, vec3(.74, .20, .13), (.30 + .45 * uFace.z) * smoothstep(.13, .02, length(vec3(abs(q.x), q.yz) - vec3(.27, .165, .29))));   // cheeks
      m.color *= 1. - .6 * smoothstep(.016, .002, eyelid(e)) * smoothstep(.03, .01, length(e) - EYESIZE);      // a dark line along the eyelid
      m.rough = .42; m.thin = .45; m.n = bump(n, vec3(a * .4, q.y * .3, 0), .012, .03 * smoothstep(.7, .5, q.y));
    } else {
      vec3 g = vec3(sin(uGaze.x) * cos(uGaze.y), sin(uGaze.y), cos(uGaze.x) * cos(uGaze.y)), v = normalize(q - vec3(sign(q.x), 1., 1.) * EYEPOS);
      float a = acos(clamp(dot(v, g), -1., 1.)), pupil = .40 + .08 * uFace.w, ring = noise(vec2(atan(v.y - g.y, v.x - g.x) * 7., 2.));
      vec3 iris = mix(vec3(.10, .035, .012), vec3(.62, .26, .05), smoothstep(.2, -.35, v.y - g.y) * .8 + .25 * ring);
      m.color = mix(vec3(.74, .70, .62), iris * smoothstep(.86, .72, a), smoothstep(.86, .80, a)); m.color *= smoothstep(pupil, pupil + .05, a) + .01;
      m.emit = iris * .22 * uFace.w * smoothstep(.84, .7, a) * smoothstep(pupil, pupil + .06, a);
      m.emit += vec3(1., .93, .82) * (.25 + 1.6 * uFace.w) * smoothstep(.985, .992, dot(v, normalize(g + vec3(-.32, .42, 0))));      // the small light that makes him alive
      m.rough = .03; m.wet = .045;
    }
  } else if (id == COAT) {
    vec3 q = (p - uBodyPos) * uBody; float a = atan(q.x, q.z), v = abs(fract(a * 7. / 6.2832) - .5);
    m.color = mix(vec3(.02, .055, .014), vec3(.045, .11, .022), smoothstep(.1, .5, v)) * (.85 + .3 * noise(vec2(a * 40., q.y * 9.))); m.color = mix(m.color, vec3(.10, .16, .045), smoothstep(.475, .49, v)); m.rough = .6; m.thin = .5; m.n = bump(n, p, .03, .06);
  } else if (id == LEAF) {
    vec3 q = (p - uHeadPos) * uHead; vec2 b = bend(q.yz, vec2(.74, -.03), uLeafB.yz, uLeafC.yz); float x = q.x - uLeafC.x * b.y * b.y;
    float vein = smoothstep(.10, .0, abs(fract(b.y * 9. - abs(x) * 5.) - .5)) * .6 + smoothstep(.010, .004, abs(x));
    m.color = mix(vec3(.09, .20, .035), vec3(.26, .34, .10), min(vein, 1.)); m.rough = .22; m.wet = .05; m.thin = .9; m.n = bump(n, p, .03, .06);
  } else if (id == ROOT) { m.color = vec3(.55, .38, .24) * (.7 + .5 * noise(p * vec3(30, 60, 30))); m.thin = .2; m.rough = .5; }
  else if (id == DROP) { m.color = vec3(.02); m.rough = .02; m.wet = .10; m.emit = 1.6 * COLD * smoothstep(.1, -.9, n.y) + vec3(3) * smoothstep(.93, .97, dot(n, normalize(vec3(.5, .6, .6)))) + .5 * WARM * uGlow; }
  return m;
}

// Fog colour. The bright part behind the trees is the moon: it also draws the cold line around everything.
vec3 sky(vec3 d) {
  float m = max(dot(d, normalize(vec3(-.35, .42, -.84))), 0.);
  return COLD * (.13 + .30 * smoothstep(-.3, .8, d.y) + .55 * pow(m, 5.) + 1.5 * pow(m, 22.));
}

// Small lights in the air: dust near the lamp, and the other flowers that wake up far away.
const vec3 FAR[9] = vec3[](vec3(1.9, .75, -1.7), vec3(-3.9, 1.0, -1.6), vec3(-.55, 1.0, -3.3), vec3(2.7, 1.2, -3.2), vec3(-5.2, 1.35, -3.0), vec3(.35, 1.1, -4.3), vec3(3.7, 2.2, -4.2), vec3(.2, 2.75, -5.0), vec3(-6.0, 2.1, -5.0));
vec3 sparks(vec3 o, vec3 d, float t) {
  vec3 s = vec3(0);
  for (int i = 0; i < 9; i++) {
    float on = smoothstep(float(i), float(i) + 1.6, uWake * 10.6); vec3 v = FAR[i] - o; float k = dot(v, d), q = length(v - d * k);
    if (k < t) s += on * vec3(1., .55, .2) * exp(-k * FOG) * (7. * smoothstep(.10, .05, q) + .035 / (q * q + .015));
  }
  for (int i = 0; i < 26; i++) {
    vec3 h = vec3(hash(vec2(i, 1)), hash(vec2(i, 2)), hash(vec2(i, 3))), c = vec3(-1.6, .1, -1.3) + vec3(3.4, 1.7, 2.6) * fract(h + uTime * vec3(.008, .012, .006) * (h.zxy + .3)) + .05 * sin(uTime * .9 + h * 40.);
    vec3 v = c - o; float k = dot(v, d), q = length(v - d * k), l = length(c - uLight);
    if (k < t) s += (WARM * uGlow * .9 / (l * l + .12) + COLD * .25) * exp(-pow(q / (.005 + .004 * h.x), 2.));
  }
  return s;
}
