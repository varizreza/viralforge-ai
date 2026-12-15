from pathlib import Path
import os
import re

targets = {
    "assets/app.js": [
        r"localStorage", r"providerConnectionId", r"connectionId", r"AI Connections",
        r"Hubungkan AI", r"function .*agent", r"render.*agent", r"provider",
        r"function .*studio", r"render.*studio", r"run-agent", r"workflow",
        r"agents\s*:", r"connections\s*:"
    ],
    "assets/bootstrap.js": [
        r"localStorage", r"user_workspaces", r"providerConnectionId",
        r"ai-connections", r"run-agent", r"connection", r"provider",
        r"scheduleSync", r"writeState"
    ],
}
out = ["# ViralForge source inspection"]
for filename, patterns in targets.items():
    lines = Path(filename).read_text().splitlines()
    hit = set()
    for i, line in enumerate(lines):
        if any(re.search(p, line, re.I) for p in patterns):
            for j in range(max(0, i-3), min(len(lines), i+5)):
                hit.add(j)
    out.append(f"\n## {filename} ({len(lines)} lines)")
    ordered = sorted(hit)
    last = -2
    for i in ordered:
        if i > last + 1: out.append("\n...")
        out.append(f"{i+1}: {lines[i][:500]}")
        last = i
summary = "\n".join(out)
summary = summary[:55000]
Path(os.environ["GITHUB_STEP_SUMMARY"]).write_text(summary)
print(f"Wrote source inspection summary ({len(summary)} chars)")\nprint(summary)
