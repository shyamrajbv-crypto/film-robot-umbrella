"""render.py PAGE.html OUTDIR WIDTH HEIGHT SAMPLES COUNT|f,f,f [--motion FILE]  -> OUTDIR/0000.jpg ... COUNT = all frames 0..COUNT-1, skips finished ones.
--motion FILE writes motion.json for the checks, COUNT frames long (0 or a list = the whole film). COUNT 0 writes only this file.
Uses Vulkan, because Windows compiles big scenes very slowly without it. Add --cpu to draw without a graphics card (slow). The page offers init(w,h) and frame(i,samples) -> base64 jpg."""
import sys, os, json, base64, time, functools, threading, http.server
from playwright.sync_api import sync_playwright
cpu = "--cpu" in sys.argv; A = [a for a in sys.argv[1:] if a != "--cpu"]; motion = None
if "--motion" in A[:-1]: i = A.index("--motion"); motion = A[i + 1]; del A[i:i + 2]
if len(A) != 6: sys.exit(__doc__)
page, out, w, h, n = os.path.abspath(A[0]), A[1], *map(int, A[2:5])
whole = "," not in A[5]; fr = range(int(A[5])) if whole else [int(x) for x in A[5].split(",") if x]
os.makedirs(out, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Q, directory=os.path.dirname(page)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    # GPU mode: hardware EGL on T4; CPU mode: SwiftShader
    if cpu:
        gpu_args = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl",
                    "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"]
        print("🔍 SwiftShader mode: rendering without GPU acceleration", flush=True)
    else:
        gpu_args = ["--use-gl=angle", "--use-angle=gl-egl", "--enable-webgl",
                    "--ignore-gpu-blocklist", "--no-sandbox"]
        # Fail-fast: check WebGL renderer and abort on SwiftShader/llvmpipe
        try:
            renderer = pg.evaluate("()=>getParameter('UNMASKED_RENDERER_WEBGL')", [])
            renderer_str = str(renderer)
            if "SwiftShader" in renderer_str or "llvmpipe" in renderer_str:
                print(f"❌ WebGL renderer detected: {renderer_str} — aborting (need real GPU, not SwiftShader/llvmpipe)")
                b.close()
                sys.exit(1)
            print(f"✅ WebGL renderer: {renderer_str} — proceeding with hardware GPU", flush=True)
        except Exception as e:
            print(f"⚠️ Could not check WebGL renderer: {e}, proceeding anyway", flush=True)
    b = p.chromium.launch(headless=True, args=gpu_args)
    pg = b.new_page(); pg.set_default_timeout(0)
    noise = lambda m: "GPU stall" in m.text or "voice.words.json" in m.location.get("url", "")   # a film without a voice is fine
    pg.on("console", lambda m: noise(m) or print("console", m.text[:1500]))
    pg.goto(f"http://127.0.0.1:{srv.server_port}/{os.path.basename(page)}")
    t = time.time(); print(pg.evaluate("([w,h])=>init(w,h)", [w, h]), f"init {time.time()-t:.1f}s", flush=True)
    if motion:
        with open(motion, "w", encoding="utf-8") as o: json.dump(pg.evaluate("n=>motion(n)", len(fr) if whole else 0), o)
    t = time.time(); k = 0
    for f in fr:
        path = f"{out}/{f:04d}.jpg"
        if whole and os.path.exists(path): continue
        data = base64.b64decode(pg.evaluate("([f,n])=>frame(f,n)", [f, n]))
        with open(path + ".tmp", "wb") as o: o.write(data)
        os.replace(path + ".tmp", path); k += 1
        if k % 25 == 0: print(f, f"{(time.time()-t)/k:.2f}s/frame", flush=True)
    print(f"done {k} frames {(time.time()-t)/max(k,1):.2f}s/frame"); b.close()
