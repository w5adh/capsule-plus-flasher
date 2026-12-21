// SPDX-License-Identifier: MIT
// Copyright (c) 2026 W5ADH
// Capsule+: the newest release and the number of radios flashed with Capsule+ (the install counter, tools/counter;
// data/site.json counter_url), at the right of the top menu on every page.
const ROOT = new URL("../../", import.meta.url);	// the site root, from static/js

// The number of radios flashed with Capsule+, at the far right of the top menu beside the newest release, in the same
// two-line style. Nothing shows when the counter can't be reached
async function count(nav) {
	const site = await (await fetch(new URL("data/site.json", ROOT))).json();
	if (!site.counter_url) return;
	const { installs } = await (await fetch(new URL("count", site.counter_url), { cache: "no-store" })).json();
	if (!Number.isFinite(installs) || installs < 0) return;
	const es = (document.documentElement.lang || "").startsWith("es");
	const box = document.createElement("span");
	box.className = "nav-release nav-count";
	box.setAttribute("role", "status");
	const label = document.createElement("span");
	label.className = "nav-release-label";
	label.textContent = es ? "Radios con Capsule+" : "Radios flashed";
	const line = document.createElement("span");
	line.className = "nav-release-line";
	const n = document.createElement("strong");
	n.textContent = installs.toLocaleString(es ? "es-ES" : "en-US");
	line.append(n);
	box.append(label, line);
	nav.append(box);
}

// The newest release in the top menu, after the tabs: its number and the day it was built (data/releases.json, the
// firmware sync's), as text
async function release(nav) {
	const { releases } = await (await fetch(new URL("data/releases.json", ROOT), { cache: "no-cache" })).json();
	const r = releases.find((x) => x.board === "dm32" && x.variant === "full") || releases[0];
	if (!r?.version) return;
	const es = (document.documentElement.lang || "").startsWith("es");
	const day = r.git_time ? new Date(r.git_time * 1000).toLocaleDateString(es ? "es-ES" : "en-US",
		{ year: "numeric", month: "short", day: "numeric" }) : "";
	const a = document.createElement("span");	// text only, kept current: no link
	a.className = "nav-release";
	a.title = (es ? "La versión más reciente de Capsule+: v" : "The newest Capsule+ release: v") + r.version.replace(/^v/, "") + (day ? `, ${day}` : "");
	const label = document.createElement("span");
	label.className = "nav-release-label";
	label.textContent = es ? "Última versión" : "Latest Release";
	a.append(label);
	// the label above the number and the day: two short lines fit beside the tabs
	const line = document.createElement("span");
	line.className = "nav-release-line";
	const v = document.createElement("strong");
	v.textContent = "v" + r.version.replace(/^v/, "");
	line.append(v);
	if (day) {
		const d = document.createElement("span");
		d.className = "nav-release-day";
		d.textContent = " · " + day;
		line.append(d);
	}
	a.append(line);
	nav.append(a);
}

// the release first, then the count after it, so the count is the last thing on the right. They sit in their own box
// beside the menu, not in it, so a phone shows them under the logo when the menu is folded away
(async () => {
	const menu = document.getElementById("site-nav");
	if (!menu) return;
	const box = document.createElement("div");
	box.className = "nav-stats";
	menu.after(box);
	await release(box).catch(() => {});
	await count(box).catch(() => {});
})();
