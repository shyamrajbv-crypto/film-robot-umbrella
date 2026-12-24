"""check_feet.py motion.json  How far each planted foot slides, in the units of the film. Exit code 1 = a foot slides.
shortcut: measures the one contact point given in "p"; when heel changes to toe, set "down" to false for that one frame."""
import json, sys

def slide(m):
    n = max(len(f.get("feet", [])) for f in m["frames"]); out = []
    for k in range(n):
        tot = frames = 0; worst = (0, 0)
        for i in range(1, len(m["frames"])):
            a, b = m["frames"][i - 1]["feet"][k], m["frames"][i]["feet"][k]
            if a["down"] and b["down"]:
                s = sum((x - y) ** 2 for x, y in zip(a["p"], b["p"])) ** .5; tot += s; frames += 1; worst = max(worst, (s, i / m["fps"]))
        out.append((tot, worst, frames))
    return out

if __name__ == "__main__":
    if len(sys.argv) != 2: sys.exit(__doc__)
    r = slide(json.load(open(sys.argv[1], encoding="utf-8")))
    if not r or not any(f for _, _, f in r): sys.exit("No planted feet in this file.")
    for k, (t, (w, at), f) in enumerate(r): print(f"foot {k}: slides {t:.4f} in total, worst {w:.4f} at {at:.2f} s, {f} planted frames")
    ok = all(w[0] < 1e-3 for _, w, _ in r); print("PASS" if ok else "FAIL: a planted foot slides"); sys.exit(not ok)
