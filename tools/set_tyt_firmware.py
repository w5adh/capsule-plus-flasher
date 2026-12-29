#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Capsule+ (W5ADH)
"""Point the site at a new Capsule+ image for a TYT radio (the MD-380 or the MD-UV380). Takes the image's release
manifest (made by the firmware build, the image next to it), copies both into firmware/<folder>/ (removing the old
ones), and rewrites that radio's entries in data/releases.json and its feature list in data/radios.json.

    python tools/set_tyt_firmware.py path/to/capsule-plus-md380-<version>.json [capsule-plus-mduv380-<version>.json]

Refuses a manifest for another radio, one that says it includes the codec, an image that doesn't match it, and an
image that would reach the codec's flash window: this repository must never carry the AMBE codec.
"""
import hashlib
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# the firmware's board: (the site's radio id, its folder under firmware/)
BOARDS = {"md380": ("md380-uhf", "md380-uhf"), "mduv380": ("mduv390-5w", "uv390"),
	  "dm1701": ("dm1701", "dm1701"), "dm36": ("dm36", "dm36")}
# the build each radio entry installs (radios.json fixed_options); releases before v1.2.2 didn't record it, and the
# default build is exactly that one, so it is written in when missing
DEFAULT_OPTIONS = {"md380": {"BAND": "uhf"}, "mduv380": {"POWER": "5w"}, "dm1701": {}, "dm36": {}}


def install(man_path, cleared):
	with open(man_path, encoding="utf-8") as f:
		m = json.load(f)
	board = m.get("board")
	if m.get("format") != "rfoundry-release/1" or board not in BOARDS:
		sys.exit("%s: not a release manifest for the MD-380 or MD-UV380" % man_path)
	radio, folder = BOARDS[board]
	if not m.get("build_options"):
		m["build_options"] = dict(DEFAULT_OPTIONS[board])
	name = m["image"]["file"]
	with open(os.path.join(os.path.dirname(os.path.abspath(man_path)), name), "rb") as f:
		image = f.read()
	sha = hashlib.sha256(image).hexdigest()
	if len(image) != m["image"]["size"] or sha != m["image"]["sha256"]:
		sys.exit("%s doesn't match its manifest" % name)
	end = int(m["ranges"][0]["addr"], 16) + len(image)
	if m["codec"]["included"] or "codec" in name or any(end > int(w["addr"], 16) for w in m["codec"]["windows"]):
		sys.exit("refused: %s would carry or reach the codec" % name)
	out = os.path.join(ROOT, "firmware", folder)
	os.makedirs(out, exist_ok=True)
	# cleared once: a radio's English and Spanish images share its folder
	if folder not in cleared:
		cleared.add(folder)
		for old in os.listdir(out):
			if old.startswith(("rfoundry-", "capsule-plus-")) or old == "SHA256SUMS":
				os.remove(os.path.join(out, old))
	base = name[:-len(".bin")]
	with open(os.path.join(out, name), "wb") as f:
		f.write(image)
	text = json.dumps(m, indent=2) + "\n"
	with open(os.path.join(out, base + ".json"), "w", encoding="utf-8", newline="\n") as f:
		f.write(text)
	with open(os.path.join(out, "SHA256SUMS"), "a", encoding="ascii", newline="\n") as f:
		f.write("%s  %s\n%s  %s\n" % (sha, name, hashlib.sha256(text.encode()).hexdigest(), base + ".json"))
	version = m["version"]
	label = "v" + version.lstrip("v")
	entry = {"board": radio, "variant": m.get("variant") or "full", "version": version, "name": "Capsule+ " + label,
		 "git": m.get("git"), "git_time": m.get("git_time") or int(os.environ.get("RELEASE_TIME") or 0) or None, "features": m.get("features", ""), "off": m.get("off"),
		 "image": "firmware/%s/%s" % (folder, name), "manifest": "firmware/%s/%s.json" % (folder, base),
		 "size": len(image), "sha256": sha}
	return (radio, entry["variant"]), entry


def main(paths):
	cleared = set()
	entries = dict(install(p, cleared) for p in paths)
	boards = {radio for radio, _ in entries}
	catalog = os.path.join(ROOT, "data", "releases.json")
	with open(catalog, encoding="utf-8") as f:
		rel = json.load(f)["releases"]
	rel = [e for e in rel if e["board"] not in boards] + sorted(entries.values(), key=lambda e: e["variant"] != "full")
	with open(catalog, "w", encoding="utf-8", newline="\n") as f:
		f.write(json.dumps({"releases": rel}, indent=1, ensure_ascii=False) + "\n")
	radios_path = os.path.join(ROOT, "data", "radios.json")
	with open(radios_path, encoding="utf-8") as f:
		radios = json.load(f)
	for r in radios["radios"]:
		full = entries.get((r["id"], "full"))
		if full:
			r.setdefault("config", {})["full"] = sorted(x for x in full["features"].split(",") if x)
	with open(radios_path, "w", encoding="utf-8", newline="\n") as f:
		f.write(json.dumps(radios, indent=1, ensure_ascii=False) + "\n")
	for (radio, variant), e in entries.items():
		print("%s %s: %s (%d bytes)" % (radio, variant, e["version"], e["size"]))


if __name__ == "__main__":
	if len(sys.argv) < 2:
		sys.exit(__doc__)
	main(sys.argv[1:])
