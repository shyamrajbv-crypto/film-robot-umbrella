"""mix.py VOICE BED OUT.wav  The bed (sea, rain, music) goes down just before every word and comes back in the gaps. As long as the bed."""
import json, subprocess, sys
if len(sys.argv) != 4: sys.exit(__doc__)
p = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", sys.argv[2]], capture_output=True, text=True, check=True).stdout)
g = ("[0:a]aresample=48000,pan=stereo|c0=c0|c1=c0,apad,asplit[v0][k];[v0]adelay=150:all=1[v];[1:a]aformat=sample_rates=48000:channel_layouts=stereo,adelay=150:all=1,apad[b];"
     "[b][k]sidechaincompress=threshold=0.015:ratio=12:attack=60:release=500[d];[v][d]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.85:level=false,atrim=start=0.155,asetpts=PTS-STARTPTS")
sys.exit(subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", sys.argv[1], "-i", sys.argv[2], "-filter_complex", g, "-t", p["format"]["duration"], "-c:a", "pcm_s16le", sys.argv[3]]).returncode)
