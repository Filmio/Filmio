"""Laat de laatste crashverslagen van Watchtivo of de spelertests kort zien."""
import glob
import json
import os

paths = sorted(glob.glob(os.path.expanduser("~/Library/Logs/DiagnosticReports/*.ips")), key=os.path.getmtime, reverse=True)
paths = [p for p in paths if os.path.basename(p).lower().startswith(("watchtivo", "xctest"))][:2]
if not paths:
    print("geen crashverslag van Watchtivo gevonden")
for path in paths:
    print("==", os.path.basename(path))
    with open(path) as f:
        d = json.loads(f.read().split("\n", 1)[1])
    print(d.get("exception"), d.get("termination"), d.get("asi"))
    images = d.get("usedImages", [])

    def show(frames, count):
        for fr in frames[:count]:
            i = fr.get("imageIndex", 0)
            print("  ", images[i].get("name") if i < len(images) else "?", fr.get("symbol"), fr.get("sourceFile", ""), fr.get("sourceLine", ""))

    if d.get("lastExceptionBacktrace"):
        print("exception:")
        show(d["lastExceptionBacktrace"], 20)
    for t in d.get("threads", []):
        if t.get("triggered"):
            print("thread", t.get("name"), t.get("queue"))
            show(t.get("frames", []), 25)
