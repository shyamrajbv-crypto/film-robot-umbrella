"""openverse.py "heavy rain" sfx/rain [MIN_SECONDS MAX_SECONDS]  -> sfx/rain1.mp3, sfx/rain2.mp3 + sfx/CREDITS.txt
Only CC0 and BY sounds (allowed in monetized videos). No key: 10 searches a day."""
import json, os, sys, urllib.error, urllib.parse, urllib.request
if len(sys.argv) not in (3, 5): sys.exit(__doc__)
q, out = sys.argv[1:3]; lo, hi = map(float, sys.argv[3:5]) if len(sys.argv) == 5 else (1, 150)
get = lambda u, t: urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "film-director-skill"}), timeout=t).read()
url = "https://api.openverse.org/v1/audio/?" + urllib.parse.urlencode({"q": q, "license": "cc0,by", "page_size": 10, "format": "json"}, safe=",")
try: d = json.loads(get(url, 40))
except urllib.error.HTTPError as e: sys.exit("Openverse says: no more searches today (about 10 a day without a key). Make the small sounds with numpy, or go on tomorrow." if e.code == 429 else f"Openverse said {e.code}. Try again in a minute.")
os.makedirs(os.path.dirname(out) or ".", exist_ok=True); n = 0
for x in d["results"]:
    if n == 2 or x["license"] not in ("cc0", "by") or not lo <= (x.get("duration") or 0) / 1000 <= hi: continue
    try: b = get(x["url"], 180)
    except OSError as e: print("skipped", x["title"], e); continue
    n += 1; f = f"{out}{n}.mp3"; open(f, "wb").write(b)
    with open(os.path.join(os.path.dirname(out) or ".", "CREDITS.txt"), "a", encoding="utf-8") as c:
        c.write(f"{os.path.basename(f)} ({x['license']}): {x['attribution']}\n   {x['foreign_landing_url']}\n")
    print(f, f"{x['duration']/1000:.0f} s", x["license"], x["title"])
if not n: sys.exit("Nothing fits. Try other words or other lengths.")
