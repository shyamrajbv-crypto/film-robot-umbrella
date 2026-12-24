"""python test_starter.py [--cpu]  -> the starter draws, frame(i) is always the same picture, and its movement passes both checks. Under a minute."""
import os, subprocess, sys, tempfile
import numpy as np
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); run = lambda f, *a: subprocess.run([sys.executable, os.path.join(here, f), *a], check=True)
with tempfile.TemporaryDirectory() as t:
    draw = lambda out, frames, *more: run("render.py", os.path.join(here, "..", "starter", "index.html"), f"{t}/{out}", "160", "90", "4", frames, *more, *sys.argv[1:])
    picture = lambda out, i: np.asarray(Image.open(f"{t}/{out}/{i:04d}.jpg").convert("L"), float)
    draw("a", "20,110,150", "--motion", f"{t}/motion.json"); draw("b", "150,20")       # again, in another order
    a = {i: picture("a", i) for i in (20, 110, 150)}
    for i, p in a.items(): assert p.mean() > 8 and p.std() > 8, f"frame {i} is black or empty"
    assert abs(a[20] - a[110]).mean() > 3 and abs(a[110] - a[150]).mean() > 3, "the frames are all the same"
    for i in (20, 150): assert abs(a[i] - picture("b", i)).mean() < .5, f"frame {i} is different the second time"
    run("check_camera.py", f"{t}/motion.json"); run("check_feet.py", f"{t}/motion.json")
print("the starter works")
