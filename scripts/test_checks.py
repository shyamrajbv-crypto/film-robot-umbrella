"""python test_checks.py  -> the checks catch a bad camera, a sliding foot, and group letters into words"""
import math
from check_camera import check
from check_feet import slide
from voice import words
cam = lambda deg: {"fps": 24, "frames": [{"cam": [0, 0, 0], "look": [math.sin(math.radians(deg(i / 24))) * 5, 0, math.cos(math.radians(deg(i / 24))) * 5]} for i in range(96)]}
assert check(cam(lambda t: 5 * t))[0] == 0                       # calm turn passes
bad, top = check(cam(lambda t: 5 * t + (20 if t > 2 else 0)))     # a jump at 2 s
assert bad and any(abs(w[1] - 2) < .1 for w in top)
assert check(cam(lambda t: 20 * t))[0] and not check(cam(lambda t: 20 * t), (0, 9))[0]
walk = lambda s: {"fps": 24, "frames": [{"feet": [{"down": i < 20, "p": [i * s if i < 20 else i, 0, 0]}]} for i in range(30)]}
assert slide(walk(0))[0][0] == 0 and abs(slide(walk(.01))[0][0] - .19) < 1e-9
assert words({"characters": list("it cracked"), "character_start_times_seconds": range(10), "character_end_times_seconds": range(1, 11)})[1] == {"w": "cracked", "s": 3, "e": 10}
print("all checks work")
