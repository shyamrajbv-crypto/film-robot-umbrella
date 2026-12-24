"""voice.py SCRIPT.txt OUT  -> OUT.mp3 + OUT.words.json (start and end of every word). Key: ELEVENLABS_API_KEY.
Optional: VOICE (voice id), MODEL (model id), SPEED."""
import base64, json, os, sys, urllib.error, urllib.request

def words(a):
    out, cur = [], None
    for ch, s, e in zip(a["characters"], a["character_start_times_seconds"], a["character_end_times_seconds"]):
        if ch.isspace(): cur = None
        elif cur: cur["w"] += ch; cur["e"] = e
        else: cur = {"w": ch, "s": s, "e": e}; out.append(cur)
    return out

if __name__ == "__main__":
    if len(sys.argv) != 3: sys.exit(__doc__)
    key = os.environ.get("ELEVENLABS_API_KEY") or sys.exit("Set ELEVENLABS_API_KEY first.")
    voice = os.environ.get("VOICE", "pqHfZKP75CvOlQylNhV4")  # Bill
    body = {"text": open(sys.argv[1], encoding="utf-8").read().strip(), "model_id": os.environ.get("MODEL", "eleven_v4"),
            "voice_settings": {"stability": .5, "similarity_boost": 1.0, "speed": float(os.environ.get("SPEED", "1"))}}
    q = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{voice}/with-timestamps?output_format=mp3_44100_128",
                               data=json.dumps(body).encode(), headers={"xi-api-key": key, "Content-Type": "application/json"})
    try: r = json.load(urllib.request.urlopen(q, timeout=300))
    except urllib.error.HTTPError as e: sys.exit(f"ElevenLabs said {e.code}: {e.read().decode(errors='replace')[:400]}")
    open(sys.argv[2] + ".mp3", "wb").write(base64.b64decode(r["audio_base64"]))
    w = words(r["alignment"]); json.dump(w, open(sys.argv[2] + ".words.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print(len(w), "words, ends at", round(w[-1]["e"], 2), "s")
