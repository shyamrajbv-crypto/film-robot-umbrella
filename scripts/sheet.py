"""sheet.py DIR OUT.jpg COLUMNS [FPS [STEP]]  -> every picture of DIR on one page, with its name.
With FPS the name is the second. STEP = take every STEP-th picture: `sheet.py frames page.jpg 5 24 24` shows one picture per second."""
import glob, os, sys
from PIL import Image, ImageDraw, ImageFont
if len(sys.argv) < 4: sys.exit(__doc__)
f = sorted(p for e in ("jpg", "png") for p in glob.glob(f"{sys.argv[1]}/*.{e}")) or sys.exit("No pictures found.")
c = int(sys.argv[3]); fps = float(sys.argv[4]) if len(sys.argv) > 4 else 0; f = f[::int(sys.argv[5]) if len(sys.argv) > 5 else 1]; w = 2400 // c
i0 = Image.open(f[0]); h = w * i0.height // i0.width; s = Image.new("RGB", (c * w, -(-len(f) // c) * h)); d = ImageDraw.Draw(s); font = ImageFont.load_default(size=max(16, w // 20))
for i, p in enumerate(f):
    n = os.path.splitext(os.path.basename(p))[0]; x, y = i % c * w, i // c * h
    s.paste(Image.open(p).convert("RGB").resize((w, h)), (x, y)); d.text((x + 8, y + 5), f"{int(n)/fps:.2f} s" if fps and n.isdigit() else n, fill=(255, 235, 120), font=font, stroke_width=2, stroke_fill=(0, 0, 0))
s.save(sys.argv[2], quality=90); print(len(f), "pictures ->", sys.argv[2])
