// SPDX-License-Identifier: MIT
// Copyright (c) 2026 W5ADH
// The Bubble home screen of a radio, cycling through the Visual styles: on the flasher's heading, for the radio being
// installed (the "bubble:radio" event app.js sends on every render), and for any element marked data-bubble-screen.
// The shape follows the radio's display (radios.json display, "color, W × H"): a tall screen gets the DM-32UV layout
// (custom-ui.patch cu_home: status strip, main bubble, last heard, key bar), a wide one the compact layout the
// 160 x 128 TYT screens have room for. A new radio needs no change here.

// The firmware's palettes (custom-ui.patch cu_pal): name, bubble, text, dim, last-heard text, call fill, text on call,
// outline (Matrix, Redline, Mono, Drive Day; "" none), screen (Drive Day; black otherwise), accents (Drive: the zone,
// the mode, the strip's mode, the keys, the battery, the talkgroups and ages heard)
export const STYLES = [
	["Charcoal", "#3a3a39", "#c9bf9f", "#69665a", "#c9bf9f", "#22a322", "#23231f"],
	["Tan", "#c9bf9f", "#3a3a39", "#969078", "#c9bf9f", "#22a322", "#23231f"],
	["Olive", "#464e24", "#c9bf9f", "#7a8054", "#c9bf9f", "#22a322", "#23231f"],
	["Navy", "#1b2a5c", "#ffffff", "#6470a0", "#ffffff", "#22a322", "#23231f"],
	["Dark", "#1f1f1e", "#ffffff", "#646462", "#ffffff", "#22a322", "#23231f"],
	["Purple", "#3a1f5c", "#ff9ecb", "#785482", "#ff9ecb", "#22a322", "#23231f"],
	["Blue", "#1b2a5c", "#9fd3ff", "#506896", "#9fd3ff", "#22a322", "#23231f"],
	["Gray", "#686868", "#ffe14d", "#969478", "#ffe14d", "#22a322", "#23231f"],
	["Green", "#22a322", "#ffffff", "#6ebe6e", "#ffffff", "#000000", "#ffffff"],
	["Light Blue", "#9fd3ff", "#08080a", "#6e96b9", "#9fd3ff", "#22a322", "#23231f"],
	["Red White Blue", "#14285a", "#ffffff", "#6473aa", "#ffffff", "#22a322", "#23231f"],
	["Oklahoma", "#841617", "#fdf9d8", "#b06e68", "#fdf9d8", "#22a322", "#23231f"],
	["Matrix", "#000008", "#1fd63a", "#0e5a1c", "#1fd63a", "#ffffff", "#08080a", "#1fd63a"],
	["Redline", "#000008", "#ff2a1f", "#641410", "#ff2a1f", "#22a322", "#23231f", "#ff2a1f"],
	["Mono", "#000008", "#ffffff", "#969696", "#ffffff", "#28d648", "#08080a", "#ffffff"],
	["Drive Night", "#26262a", "#ffffff", "#9898a0", "#ffffff", "#30d158", "#08080a", "", "#000000",
		{ acz: "#64d2ff", acm: "#ff9f0a", acs: "#64d2ff", ack: "#0a84ff", acb: "#30d158", ach: "#64d2ff", acd: "#9898a0" }],
	["Drive Day", "#ffffff", "#141418", "#6c6c74", "#141418", "#28aa4b", "#ffffff", "#d6d6de", "#ececf2",
		{ acz: "#0a96d2", acm: "#f08700", acs: "#0a96d2", ack: "#007aff", acb: "#28aa4b", ach: "#0a96d2", acd: "#6c6c74" }],
];

const NS = "http://www.w3.org/2000/svg";
const rect = (x, y, w, h, c, r = 0) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}"${r ? ` rx="${r}"` : ""}/>`;
const text = (x, y, s, c, size, anchor = "start") =>
	`<text class="${c}" x="${x}" y="${y}" font-size="${size}"${anchor !== "start" ? ` text-anchor="${anchor}"` : ""}>${s}</text>`;
const meter = (x, y, seg, gap, lit) =>
	Array.from({ length: 8 }, (_, i) => rect(x + i * (seg + gap), y, seg, seg, i < lit ? "rxf" : "dimf", 2)).join("");
const signal = (x, base, bar, step) =>
	Array.from({ length: 4 }, (_, i) => rect(x + i * (bar + 2), base - (4 + i * step), bar, 4 + i * step, i < 3 ? "tanf" : "dimf")).join("");
// the outline is 2 px on the tall screen, 1 px on the small one (cu_battery's proportions)
const battery = (x, cy, w, h) => {
	const b = h >= 14 ? 2 : 1, y = cy - h / 2, nub = Math.round(h / 2);
	return rect(x, y, w, h, "tanf", b + 1) + rect(x + b, y + b, w - 2 * b, h - 2 * b, "boxf", b) +
		rect(x + 2 * b, y + 2 * b, Math.round((w - 4 * b) * 0.87), h - 4 * b, "tanf", 1) + rect(x + w, cy - nub / 2, b + 1, nub, "tanf");
};

// 240 x 320, as cu_home() draws the DM-32UV, receiving a DMR call
function tall() {
	const heard = [["W5ADH", "TG 91", "NOW"], ["&gt;WORLDWIDE", "TG 91", "4M AGO"], ["&gt;TEXAS", "TG 3148", "18M AGO"], ["&gt;OKLAHOMA", "TG 3140", "1H AGO"]];
	return [240, 320, rect(3, 3, 234, 32, "bub", 9) + rect(8, 7, 46, 24, "rxf", 5) + text(31, 24, "RX", "rxi", 14, "middle") +
		text(62, 24, "DMR", "acs", 14) + signal(140, 27, 3, 4) + battery(168, 19, 29, 16) + text(232, 24, "87%", "tan", 13, "end") +
		rect(3, 39, 234, 168, "bub", 10) + text(120, 53, "LOCAL", "acz", 11, "middle") + text(225, 53, "DMR", "acm", 11, "end") +
		text(120, 104, "W5ADH", "rxc", 44, "middle") + text(120, 142, "TG 91 WORLDWIDE", "tan", 14, "middle") +
		text(120, 166, "TS1 CC1", "tan", 14, "middle") + meter(66, 191, 10, 4, 6) +
		`<g class="heard">` + heard.map(([a, b, c], i) => text(6, 225 + i * 18, a, "hrd", 13) + text(100, 225 + i * 18, b, "ach", 13) +
			text(234, 225 + i * 18, c, "acd", 13, "end")).join("") + `</g>` +
		rect(3, 287, 234, 30, "bub", 9) + text(14, 308, "MENU", "ack", 16) + text(226, 308, "A/B", "ack", 16, "end")];
}

// 160 x 128 (the MD-380 and MD-UV380): the same parts, with no room for the last heard list
function wide() {
	return [160, 128, rect(2, 2, 156, 20, "bub", 6) + rect(5, 5, 26, 14, "rxf", 3) + text(18, 16, "RX", "rxi", 10, "middle") +
		text(36, 16, "DMR", "acs", 10) + signal(92, 18, 2, 3) + battery(113, 12, 19, 10) + text(156, 16, "87%", "tan", 9, "end") +
		rect(2, 25, 156, 80, "bub", 7) + text(80, 36, "LOCAL", "acz", 8, "middle") + text(151, 36, "DMR", "acm", 8, "end") +
		text(80, 62, "W5ADH", "rxc", 24, "middle") + text(80, 78, "TG 91 WORLDWIDE", "tan", 10, "middle") + meter(42, 91, 7, 3, 6) +
		rect(2, 108, 156, 18, "bub", 6) + text(9, 121, "MENU", "ack", 10) + text(151, 121, "A/B", "ack", 10, "end")];
}

// The radio's display as [width, height]: radios.json "color, 160 × 128"; a radio without one is drawn tall
export function displaySize(radio) {
	const m = /(\d+)\s*[×x]\s*(\d+)/.exec(radio?.display || "");
	return m ? [Number(m[1]), Number(m[2])] : [240, 320];
}

export function screenSvg(radio) {
	const [dw, dh] = displaySize(radio);
	const [w, h, body] = dw > dh ? wide() : tall();
	const el = document.createElementNS(NS, "svg");
	el.setAttribute("viewBox", `0 0 ${w} ${h}`);
	el.setAttribute("class", `bx-screen ${dw > dh ? "bx-wide" : "bx-tall"}`);
	el.setAttribute("role", "img");
	el.setAttribute("aria-label", `${radio?.name || "Radio"}: the Bubble home screen`);
	el.innerHTML = `<rect class="bgf" width="${w}" height="${h}"/>${body}`;
	return el;
}

export function applyStyle(el, i) {
	const [, box, tx, dim, heard, rx, rxink, line, bg, acc] = STYLES[i];
	for (const [k, v] of Object.entries({ "--box": box, "--tx": tx, "--dim": dim, "--heard": heard, "--rx": rx, "--rxink": rxink,
		"--line": line || "transparent", "--bg": bg || "#000" })) el.style.setProperty(k, v);
	for (const k of ["acz", "acm", "acs", "ack", "acb", "ach", "acd"])
		if (acc?.[k]) el.style.setProperty("--" + k, acc[k]); else el.style.removeProperty("--" + k);
}

// One cycle for every screen on the page, so they change together
const screens = new Set();
let cur = 0;
const still = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
function tick() {
	cur = (cur + 1) % STYLES.length;
	for (const s of screens) s.show(cur);
}
if (!still) setInterval(tick, 2600);

// Fill a <figure> with the radio's screen and a caption that names the style; again with another radio replaces it
export function mount(fig, radio) {
	for (const s of screens) if (s.fig === fig) screens.delete(s);
	const svg = screenSvg(radio), name = document.createElement("span"), cap = document.createElement("figcaption");
	name.className = "bx-style";
	const model = document.createElement("span");
	model.className = "bx-model";
	model.textContent = radio?.name || "";
	cap.append(name, model);
	fig.replaceChildren(svg, cap);
	const s = { fig, show: (i) => { applyStyle(svg, i); name.textContent = STYLES[i][0]; } };
	s.show(cur);
	screens.add(s);
}

// The flasher's heading: the radio being installed, or the DM-32UV before one is picked
const head = document.querySelector("[data-bubble-screen]");
if (head) {
	let shown;
	const radios = fetch(new URL("../../data/radios.json", import.meta.url)).then((r) => r.json()).then((d) => d.radios).catch(() => []);
	const show = async (radio) => {
		const r = radio || (await radios).find((x) => x.id === head.dataset.bubbleScreen) || null;
		if (r?.id === shown && head.firstChild) return;
		shown = r?.id;
		mount(head, r);
	};
	document.addEventListener("bubble:radio", (e) => show(e.detail));
	show(null);
}

// The radio's screenshots (static/img/shots/shots.json, by radios.json flash.board), in a row that scrolls sideways,
// under the flasher's heading: hidden for a radio that has none
const strip = document.querySelector("[data-bubble-shots]");
if (strip) {
	const base = new URL("../../", import.meta.url);
	const shots = fetch(new URL("static/img/shots/shots.json", base), { cache: "no-cache" })	// never a stale list: its image addresses change with the images
	.then((r) => r.json()).then((d) => d.boards).catch(() => ({}));
	let shownBoard;
	const fill = async (radio) => {
		const board = radio?.flash?.board || strip.dataset.bubbleShots;
		if (board === shownBoard) return;
		shownBoard = board;
		const list = (await shots)[board] || [];
		strip.hidden = !list.length;
		if (!list.length) return strip.replaceChildren();
		const name = radio?.name || "";
		const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
		const head = h("div", "bx-shots-head"), title = h("h2", "", name ? `${name} screens` : "On the radio");
		const prev = h("button", "bx-shots-btn", "‹"), next = h("button", "bx-shots-btn", "›");
		prev.type = next.type = "button";
		prev.setAttribute("aria-label", "Previous screen");
		next.setAttribute("aria-label", "Next screen");
		head.append(title, h("span", "bx-shots-note", "Charcoal style, representative screens"), prev, next);
		const row = h("div", "bx-shots-row");
		row.tabIndex = 0;
		row.setAttribute("aria-label", `${name} screenshots`);
		for (const s of list) {
			const fig = h("figure", "bx-shot"), img = document.createElement("img");
			img.src = new URL(s.src, base).href;
			img.alt = `${name}: ${s.label}`;
			img.loading = "lazy";
			fig.append(img, h("figcaption", "", s.label));
			row.append(fig);
		}
		const step = (dir) => row.scrollBy({ left: dir * (row.firstChild.getBoundingClientRect().width + 14), behavior: "smooth" });
		prev.onclick = () => step(-1);
		next.onclick = () => step(1);
		row.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); step(e.key === "ArrowLeft" ? -1 : 1); } });
		strip.replaceChildren(head, row);
	};
	document.addEventListener("bubble:radio", (e) => fill(e.detail));
	fetch(new URL("data/radios.json", base)).then((r) => r.json())
		.then((d) => { if (!shownBoard) fill(d.radios.find((x) => x.flash.board === strip.dataset.bubbleShots)); }).catch(() => {});
}
