"""render_cdp.py PAGE.html OUTDIR WIDTH HEIGHT SAMPLES COUNT|f,f,f [--motion FILE] [--cpu]

Render frames using Chromium via Chrome DevTools Protocol (no Playwright needed).
Same interface as render.py: draws OUTDIR/0000.jpg ... COUNT = all frames 0..COUNT-1, skips finished ones.
--motion FILE writes motion.json for the checks. COUNT 0 writes only motion.json.
--cpu uses software rendering.
"""
import sys, os, json, base64, time, subprocess, threading, functools, asyncio, http.server, urllib.request
from websockets.asyncio.client import connect

cpu = "--cpu" in sys.argv
A = [a for a in sys.argv[1:] if a != "--cpu"]
motion = None
if "--motion" in A[:-1]:
    i = A.index("--motion"); motion = A[i + 1]; del A[i:i + 2]
if len(A) != 6:
    sys.exit(__doc__)
page, out, w, h, n = os.path.abspath(A[0]), A[1], int(A[2]), int(A[3]), int(A[4])
whole = "," not in A[5]
fr = range(int(A[5])) if whole else [int(x) for x in A[5].split(",") if x]
os.makedirs(out, exist_ok=True)

# ---- local HTTP server to serve the film folder ----
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Q, directory=os.path.dirname(page)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
PORT = srv.server_port
url = f"http://127.0.0.1:{PORT}/{os.path.basename(page)}"

# ---- launch Chromium headless with remote debugging ----
debug_port = 9222
args = [
    "chromium-browser",
    "--headless=new",
    f"--remote-debugging-port={debug_port}",
    "--no-sandbox",
    "--disable-gpu-sandbox",
    "--disable-software-rasterizer",
    "--disable-dev-shm-usage",
    "--disable-background-networking",
    "--disable-default-apps",
    "--disable-extensions",
    "--disable-sync",
    "--metrics-recording-only",
    "--mute-audio",
    "--no-first-run",
    "--hide-scrollbars",
    "--window-size=2048,2048",
]
if cpu:
    args += ["--use-angle=swiftshader", "--disable-gpu"]
else:
    args += ["--use-angle=vulkan", "--enable-gpu", "--ignore-gpu-blocklist", "--force_high_performance_gpu"]
proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def cleanup():
    try:
        proc.terminate()
        proc.wait(timeout=5)
    except Exception:
        try: proc.kill()
        except Exception: pass

async def get_debugger_url():
    for _ in range(60):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{debug_port}/json/version", timeout=2) as r:
                data = json.load(r)
            return data["webSocketDebuggerUrl"]
        except Exception:
            await asyncio.sleep(0.5)
    raise RuntimeError("Chromium debugging port never came up")

class CDP:
    def __init__(self, ws):
        self.ws = ws
        self.next_id = 1
        self.pending = {}   # id -> asyncio.Future
        self.events = asyncio.Queue()
        self.reader_task = None

    async def start(self):
        self.reader_task = asyncio.create_task(self._reader())

    async def _reader(self):
        try:
            async for raw in self.ws:
                rep = json.loads(raw)
                if "id" in rep and rep["id"] in self.pending:
                    fut = self.pending.pop(rep["id"])
                    if "error" in rep:
                        fut.set_exception(RuntimeError(f"CDP error: {rep['error']}"))
                    else:
                        fut.set_result(rep.get("result", {}))
                else:
                    await self.events.put(rep)
        except Exception as e:
            # signal all pending
            for fut in self.pending.values():
                if not fut.done():
                    fut.set_exception(e)

    async def send(self, method, params=None, session_id=None):
        self.next_id += 1
        msg = {"id": self.next_id, "method": method}
        if params: msg["params"] = params
        if session_id: msg["sessionId"] = session_id
        fut = asyncio.get_event_loop().create_future()
        self.pending[self.next_id] = fut
        await self.ws.send(json.dumps(msg))
        return await fut

    async def event(self, method, session_id=None, timeout=30):
        deadline = asyncio.get_event_loop().time() + timeout
        while True:
            remaining = deadline - asyncio.get_event_loop().time()
            if remaining <= 0:
                raise TimeoutError(f"Waiting for event {method}")
            ev = await asyncio.wait_for(self.events.get(), timeout=remaining)
            if ev.get("method") == method and ev.get("params", {}).get("sessionId") == session_id:
                return ev

async def main():
    ws_url = await get_debugger_url()
    async with connect(ws_url) as ws:
        cdp = CDP(ws)
        await cdp.start()

        # Create a page target for our URL
        res = await cdp.send("Target.createTarget", {"url": url})
        target_id = res["targetId"]
        res = await cdp.send("Target.attachToTarget", {"targetId": target_id, "flatten": True})
        session_id = res["sessionId"]

        # Wait for page load
        await cdp.send("Page.enable", session_id=session_id)
        await cdp.send("Page.navigate", {"url": url}, session_id=session_id)
        await cdp.event("Page.loadEventFired", session_id=session_id)

        # Call init(w, h)
        expr = f"init({w}, {h})"
        res = await cdp.send("Runtime.evaluate", {
            "expression": expr,
            "returnByValue": True,
            "awaitPromise": True,
        }, session_id=session_id)
        init_text = res.get("result", {}).get("value", "")
        print(f"{w}x{h}, {init_text}", flush=True)

        # Motion data (if requested)
        if motion:
            count = len(fr) if whole else 0
            expr = f"motion({count})"
            res = await cdp.send("Runtime.evaluate", {
                "expression": expr,
                "returnByValue": True,
                "awaitPromise": True,
            }, session_id=session_id)
            motion_data = res.get("result", {}).get("value", {})
            with open(motion, "w", encoding="utf-8") as f:
                json.dump(motion_data, f)
            print(f"motion.json written ({len(motion_data.get('frames', []))} frames)", flush=True)

        # Render frames
        t = time.time(); k = 0
        for f in fr:
            path = f"{out}/{f:04d}.jpg"
            if whole and os.path.exists(path):
                continue
            expr = f"frame({f}, {n})"
            res = await cdp.send("Runtime.evaluate", {
                "expression": expr,
                "returnByValue": True,
                "awaitPromise": True,
            }, session_id=session_id)
            b64 = res.get("result", {}).get("value", "")
            if not b64:
                raise RuntimeError(f"Frame {f} returned empty image")
            data = base64.b64decode(b64)
            with open(path + ".tmp", "wb") as fo:
                fo.write(data)
            os.replace(path + ".tmp", path)
            k += 1
            if k % 25 == 0:
                print(f, f"{(time.time()-t)/k:.2f}s/frame", flush=True)
        print(f"done {k} frames {(time.time()-t)/max(k,1):.2f}s/frame", flush=True)

try:
    asyncio.run(main())
finally:
    cleanup()
