"""check_camera.py motion.json [--circle START END]  Turn speed and jolts on every frame. Limit 10 degrees/s, 30 inside a planned circle.
Exit code 1 = something is over the limit."""
import json, sys
import numpy as np

def check(m, circle=(1, 0)):
    fps = m["fps"]; p = np.array([f["cam"] for f in m["frames"]], float); l = np.array([f["look"] for f in m["frames"]], float)
    d = l - p; dist = np.linalg.norm(d, axis=1); f = d / dist[:, None]; T = np.arange(1, len(p)) / fps
    ang = np.degrees(np.arctan2(np.linalg.norm(np.cross(f[:-1], f[1:]), axis=1), (f[:-1] * f[1:]).sum(1)))
    turn = ang * fps; v = np.diff(p, axis=0) * fps
    tj = np.r_[0, np.linalg.norm(np.diff(np.diff(f, axis=0), axis=0), axis=1)] * 57.3 * fps      # change of turn in one frame, deg/s
    pj = np.r_[0, np.linalg.norm(np.diff(v, axis=0), axis=1)] / dist[1:]                            # change of speed in one frame, in distances/s
    lim = np.where((T >= circle[0]) & (T <= circle[1]), 30., 10.)
    rows = [("turn speed", turn, lim, "deg/s"), ("sudden turn", tj, lim * 0 + 2, "deg/s in one frame"), ("sudden push", pj, lim * 0 + .05, "distances/s in one frame")]
    worst, bad = [], 0
    for n, x, li, u in rows:
        bad += int((x > li).sum()); worst += [(x[i] / li[i], T[i], n, x[i], u, li[i]) for i in range(len(T))]
    top = []
    for w in sorted(worst, reverse=True):
        if all(abs(w[1] - o[1]) >= .5 for o in top): top.append(w)
        if len(top) == 3: break
    return bad, top

if __name__ == "__main__":
    if len(sys.argv) < 2: sys.exit(__doc__)
    c = (1, 0)
    if "--circle" in sys.argv: i = sys.argv.index("--circle"); c = tuple(map(float, sys.argv[i + 1:i + 3]))
    bad, top = check(json.load(open(sys.argv[1], encoding="utf-8")), c)
    for i, (r, t, n, x, u, li) in enumerate(top, 1): print(f"{i}. {t:6.2f} s  {n}: {x:.2f} {u} (limit {li:g})")
    print("PASS" if not bad else f"FAIL: {bad} checks over the limit"); sys.exit(bool(bad))
