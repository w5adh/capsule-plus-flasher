// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// The flasher page's DOM helpers and strings, shared by app.js and the views beside it (c7000ui.js).

import { note } from "../diag.js?v=9d12d6e6c4";
import { page, LANG } from "../i18n.js?v=c0ea2b4cfd";

// the page's strings (../i18n.js): t(key, fmt), tOr(key, repository text), num(n) and date(d, options) in its language
export const { t, num } = page;
export const tOr = page.opt;
export const date = page.date;
export { LANG };
export const ROOT = globalThis.document?.body.dataset.root || "";
// the root of the page's language (data-home): links to other pages, so they stay in the visitor's language
export const HOME = globalThis.document?.body.dataset.home ?? ROOT;

export function h(tag, attrs = {}, ...children) {
	const el = document.createElement(tag);
	for (const [k, v] of Object.entries(attrs || {})) {
		if (v === false || v === null || v === undefined) continue;
		if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
		else if (k === "class") el.className = v;
		else el.setAttribute(k, v === true ? "" : v);
	}
	for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
	return el;
}

// An SVG element (createElement would make an HTML one that doesn't draw)
export function svg(tag, attrs = {}, ...children) {
	const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
	for (const [k, v] of Object.entries(attrs || {})) if (v !== false && v !== null && v !== undefined) el.setAttribute(k, v);
	for (const c of children.flat()) if (c) el.append(c);
	return el;
}

export function download(name, bytes, type = "application/octet-stream") {
	const url = URL.createObjectURL(new Blob([bytes], { type }));
	const a = h("a", { href: url, download: name });
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// A bundle's ISO time as people read it, in their own time zone
export function localTime(iso) {
	const d = new Date(iso);
	return isNaN(d) ? String(iso || "") : date(d, { dateStyle: "medium", timeStyle: "short" });
}

// What a backup holds, in words: one name per part, its file name when there's no word for it
export function partNames(parts) {
	return [...parts.values()].map((p) => {
		const k = `flash.part.${p.what}`;
		return (t(k) !== k ? t(k) : p.file) + (p.complete ? "" : ` (${t("flash.part.incomplete")})`);
	}).join(", ");
}

export async function readFile(input) {
	const f = input.files?.[0];
	return f ? { name: f.name, data: new Uint8Array(await f.arrayBuffer()) } : null;
}

export function filePicker(label, accept, onFile) {
	const input = h("input", { type: "file", accept });
	input.addEventListener("change", async () => {
		const f = await readFile(input);
		if (f) onFile(f);
	});
	return h("label", { class: "file-pick" }, h("span", {}, label), input);
}

// A bar that never looks frozen: it shimmers while work is under way (set() below 100%), and once nothing has changed
// for STALL_S seconds it says how long it has been waiting. Work that ends short of 100% (an error, a flash task
// finished) ends it with stopBars(): a failed step must not keep saying it waits for the radio.
const STALL_S = 4;
const running = new Set();

// Whether a bar is moving: work on the radio or a build is under way
export const barsRunning = () => running.size > 0;

// Ends every bar's shimmer and wait line, wherever it stopped: errorNotice(), a "bad" notice() and flashFinished() call it
export function stopBars() {
	for (const stop of [...running]) stop();
}

// stay: the warning to keep the page in front, shown only while the bar moves (a radio transfer; false for a download)
// Capsule+: the install meter, the HUD's segmented signal ring grown large. 0 at the lower left, clockwise to 100 at
// the lower right
function gauge() {
	const N = 45, SWEEP = 270, START = 135;	// SVG degrees: 0 is right, clockwise
	const at = (r, deg) => [160 + r * Math.cos(deg * Math.PI / 180), 160 + r * Math.sin(deg * Math.PI / 180)].map((v) => v.toFixed(2)).join(" ");
	const arc = (r, a, b) => `M ${at(r, a)} A ${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${at(r, b)}`;
	const segs = Array.from({ length: N }, (_, i) => {
		const a = START + (SWEEP * i) / N;
		return svg("path", { class: "cp-seg", d: arc(124, a + 0.7, a + SWEEP / N - 0.7) });
	});
	const ticks = Array.from({ length: 11 }, (_, i) => {
		const a = START + (SWEEP * i) / 10;
		return svg("path", { class: "cp-tick", d: `M ${at(141, a)} L ${at(i % 5 ? 147 : 152, a)}` });
	});
	const num = svg("text", { class: "cp-num", x: 160, y: 176 }, "0%");
	const end = (label, deg) => { const [x, y] = at(152, deg).split(" "); return svg("text", { class: "cp-end", x, y: Number(y) + 20 }, label); };
	const el = h("div", { class: "cp-gauge", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": 0 },
		svg("svg", { viewBox: "0 0 320 300", "aria-hidden": "true" },
			svg("path", { class: "cp-rim", d: arc(137, START, START + SWEEP) }), ...ticks, ...segs,
			svg("circle", { class: "cp-ring", cx: 160, cy: 160, r: 104 }), svg("circle", { class: "cp-ring cp-dash", cx: 160, cy: 160, r: 92 }),
			num, end("0", START), end("100", START + SWEEP)));
	return {
		el,
		set(pct) {
			const lit = Math.floor((pct * N) / 100);
			segs.forEach((s, i) => { s.classList.toggle("on", i < lit); s.classList.toggle("tip", i === lit - 1 && pct < 100); });
			num.textContent = `${pct}%`;
			el.classList.toggle("done", pct >= 100);
		},
	};
}

export function progressBar({ stay = true, meter = false } = {}) {
	const bar = h("span");
	const text = h("span", { class: "small muted" });
	const wait = h("span", { class: "small muted progress-wait", role: "status", hidden: true });
	const dial = meter ? gauge() : null;
	const track = dial ? dial.el : h("div", { class: "progress", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100 }, bar);
	const warn = stay ? h("p", { class: "notice bad progress-stay", hidden: true }, h("strong", {}, t("flash.stay_on_page"))) : null;
	const el = h("div", { class: meter ? "cp-meter" : "" }, track, text, wait, warn);
	let timer = null, changed = 0, key = "";
	const stop = () => {
		clearInterval(timer);
		timer = null;
		running.delete(stop);
		wait.hidden = true;
		if (warn) warn.hidden = true;
		track.classList.remove("active");
	};
	const tick = () => {
		if (!el.isConnected) return stop();
		const s = Math.floor((Date.now() - changed) / 1000);
		wait.hidden = s < STALL_S;
		if (!wait.hidden) wait.textContent = t("flash.progress.waiting", { s });
	};
	return {
		el,
		warn,	// a layout may place the stay-on-this-page warning apart from the meter
		set(done, total, label = "") {
			const pct = total ? Math.round((100 * done) / total) : 0;
			bar.style.width = pct + "%";
			dial?.set(pct);
			track.setAttribute("aria-valuenow", pct);
			text.textContent = dial ? label : `${label} ${pct}%`.trim();
			// any new position or wording counts as life
			const now = `${done}/${total}/${label}`;
			if (now !== key) { key = now; changed = Date.now(); wait.hidden = true; }
			if (pct >= 100) return stop();
			track.classList.add("active");
			if (warn) warn.hidden = false;
			if (!timer) { timer = setInterval(tick, 1000); running.add(stop); }
		},
	};
}

export function logBox() {
	const el = h("pre", { class: "log", "aria-live": "off" });
	return { el, add(line) { el.textContent += line + "\n"; el.scrollTop = el.scrollHeight; note(line); } };
}

export const notice = (text, kind = "") => {
	if (kind === "bad") stopBars();
	return h("p", { class: `notice ${kind}` }, text);
};
// A turning circle for a wait with no progress to show. A redraw makes a new one: the delay keeps it at the angle the old
// one had, so a redraw every few seconds doesn't make it jump.
export const spinner = () => {
	const period = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 2400 : 800;	// as in site.css
	return h("span", { class: "spinner", "aria-hidden": "true", style: `animation-delay: -${Date.now() % period}ms` });
};
export const button = (label, onclick, { primary = false, disabled = false, danger = false, quiet = false } = {}) =>
	h("button", { class: `btn${primary ? " btn-primary" : ""}${danger ? " btn-danger" : ""}${quiet ? " btn-quiet" : ""}`, type: "button", onclick, disabled }, label);

export function panel(title, ...children) {
	return h("section", { class: "panel" }, h("h2", {}, title), ...children);
}
