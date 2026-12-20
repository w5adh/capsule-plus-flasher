// SPDX-License-Identifier: MIT
// Copyright (c) 2026 W5ADH
// Capsule+: the bar at the top of every page with the number of radios flashed with Capsule+, from the install counter
// (tools/counter; data/site.json counter_url). Nothing shows when the counter can't be reached.
const ROOT = new URL("../../", import.meta.url);	// the site root, from static/js

async function show() {
	const site = await (await fetch(new URL("data/site.json", ROOT))).json();
	if (!site.counter_url) return;
	const { installs } = await (await fetch(new URL("count", site.counter_url), { cache: "no-store" })).json();
	if (!Number.isFinite(installs) || installs < 0) return;
	const es = (document.documentElement.lang || "").startsWith("es");
	const n = installs.toLocaleString(es ? "es-ES" : "en-US");
	const bar = document.createElement("div");
	bar.className = "capsule-count-bar";
	bar.setAttribute("role", "status");
	const strong = document.createElement("strong");
	strong.textContent = n;
	bar.append(es ? "Radios con Capsule+ instalado: " : "Radios flashed with Capsule+: ", strong);
	document.body.prepend(bar);
}

show().catch(() => {});

// The newest release in the top menu, after the tabs: its number and the day it was built (data/releases.json, the
// firmware sync's), as text
async function release() {
	const nav = document.getElementById("site-nav");
	if (!nav) return;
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

release().catch(() => {});
