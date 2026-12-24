"""film.py FRAMES OUT.mp4 FPS [SOUND]  -> one video from FRAMES/0000.jpg, 0001.jpg ... Stops when a frame is missing, and counts the frames of the result."""
import glob, os, subprocess, sys
if len(sys.argv) not in (4, 5): sys.exit(__doc__)
d, out, fps = sys.argv[1:4]; sound = sys.argv[4:]
names = {os.path.basename(p) for p in glob.glob(f"{glob.escape(d)}/[0-9]*.jpg")}; n = len(names)
if not n: sys.exit(f"No frames in {d}")
missing = [i for i in range(n) if f"{i:04d}.jpg" not in names]
if missing: sys.exit(f"Frame {missing[0]:04d}.jpg is missing, {len(missing)} in total. Run render.py again: it draws only the missing ones.")
cmd = ["ffmpeg", "-y", "-v", "error", "-framerate", fps, "-i", f"{d}/%04d.jpg"]
if sound: cmd += ["-i", sound[0], "-af", "apad", "-c:a", "aac", "-b:a", "192k"]          # a short sound gets silence at the end, a long one is cut
cmd += ["-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709:out_range=tv,format=yuv420p", "-frames:v", str(n), "-t", str(n / float(fps)),
        "-c:v", "libx264", "-crf", "16", "-preset", "slow", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-movflags", "+faststart", out]
if subprocess.run(cmd).returncode: sys.exit("ffmpeg could not make the video.")
got = int(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", out], text=True).strip().strip(","))
print(f"{out}: {got} frames, {got / float(fps):.2f} s, {os.path.getsize(out) / 1e6:.1f} MB", "PASS" if got == n else f"FAIL: there are {n} pictures"); sys.exit(got != n)
