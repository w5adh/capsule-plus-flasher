// SPDX-License-Identifier: MIT
// Copyright (c) 2026 W5ADH
// "Try it before you flash": the radio's screen code (the firmware's UI host simulator, built for the browser by
// .github/workflows/emulator.yml into static/emu/<tree>/) running on the flasher's page, for the radio being
// installed (the "bubble:radio" event app.js sends). It loads only when the visitor starts it. Keys, a hold-to-talk
// PTT and a simulated call drive it; nothing connects to a radio.

import { STYLES, displaySize } from "./bubble-screen.js?v=10";

const box = document.querySelector("[data-bubble-emu]");
const base = new URL("../../", import.meta.url);
// the simulator tree each radio's screens come from (radios.json flash.board), and its Visual style numbers in
// STYLES order (UI_STYLE_* of that tree: the DM-32UV's custom-ui.patch, tyt/core/ui/ui_svc.h)
// The DM-1701 shares the MD-UV380's 160 x 128 screen and the UV380 family's screen code: the TYT tree's simulator
// The DM-36 is the DM-32UV's sibling: the same HR_C7000, the same 240 x 320 screen and keys, the same screen code
const TREES = { dm32: "dm32", md380: "tyt", mduv380: "tyt", dm1701: "tyt", dm36: "dm32" };
const STYLE_IDS = { dm32: (i) => 4 + i, tyt: (i) => (i === 0 ? 2 : i === 1 ? 1 : i + 1) };
// The drawing's keys (key-<name> in static/img/radios/*.svg) to the simulator's: what each does on that radio
const DIGITS = Object.fromEntries([..."0123456789"].map((d) => [d, d]));
const KEYMAP = {
	// DM-32UV: the list key left of the pad is MENU/OK, the house key right of it BACK, P1/P2 the pad's sides
	dm32: { ...DIGITS, green: "ok", red: "back", up: "up", down: "down", left: "left", right: "right", star: "quick", hash: "ctx", ptt: "ptt" },
	// MD-380 / MD-UV380: the green key is MENU/OK, the red one BACK
	tyt: { ...DIGITS, green: "ok", red: "back", up: "up", down: "down", star: "quick", hash: "ctx", ptt: "ptt" },
};
// DM-36: the DM-32UV's keys without left and right, and its side keys as Capsule+ sets them: SK1 scans, SK2 dual watch
KEYMAP.dm36 = { ...KEYMAP.dm32, sk1: "scankey", sk2: "dualkey" };
// Each radio's drawing, cropped to the radio's face (no antenna, no battery pack)
const PICTURES = {
	dm32: { src: "static/img/radios/dm32-frame.svg", crop: [0, 250, 590, 1040], width: 215 },
	md380: { src: "static/img/radios/md380-frame.svg", crop: [0, 480, 360, 650], width: 260 },
	mduv380: { src: "static/img/radios/mduv390.svg", crop: [0, 480, 360, 650], width: 260 },
	dm1701: { src: "static/img/radios/dm1701.svg", crop: [0, 300, 610, 1150], width: 240 },
	// RadioFoundry's DM-36 drawing (MIT): its keys and the side keys PTT, SK1 and SK2
	dm36: { src: "static/img/radios/dm36.svg", crop: [20, 177, 720, 1879], width: 330 },
};
const KEYBOARD = { ArrowUp: "up", ArrowDown: "down", Enter: "ok", Escape: "back", Backspace: "back", "*": "quick", "#": "ctx" };

const h = (tag, attrs = {}, ...kids) => {
	const e = document.createElement(tag);
	for (const [k, v] of Object.entries(attrs)) k.startsWith("on") ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v);
	e.append(...kids);
	return e;
};

let current = null;	// { tree, radio, stop }
// The Emulator page (data-bubble-emu-pick): a list of every radio with an emulator above it, chosen by #radio=<id>
const picker = box?.hasAttribute("data-bubble-emu-pick");
let radios = [], started = false;

function heading(radio, title) {
	if (!picker) return [h("h2", {}, title)];
	const sel = h("select", { "aria-label": "Radio model" },
		...radios.map((r) => h("option", { value: r.id, ...(r.id === radio.id ? { selected: "" } : {}) }, r.name)));
	sel.addEventListener("change", () => {
		const r = radios.find((x) => x.id === sel.value);
		history.replaceState(null, "", "#radio=" + r.id);
		render(r);
	});
	return [h("label", { class: "bx-emu-pick" }, h("span", {}, "Radio"), sel)];
}

// A radio still in development (radios.json status below supported, flash.experimental_guide: where to ask for a test
// file): said above its emulator
function devNote(radio) {
	const ask = radio?.flash?.experimental_guide;
	// only a radio this site hosts no firmware for (the DM-1701): one with a release is installed from the flasher
	if (!radio || radio.status === "supported" || !ask || !["dm1701", "dm36"].includes(radio.flash.experiment)) return [];
	const later = false;	// a radio with no test build yet would say "sign up" and "when one is ready"
	const link = h("a", { href: ask, target: "_blank", rel: "noopener" }, later ? "sign up" : "send a request");
	return [h("p", { class: "bx-emu-dev" }, h("strong", {}, "Still in development. "),
		`Capsule+ for the ${radio.name} hasn't been tested on a real radio yet, and its firmware isn't on the flasher. If you'd like to test it, `,
		link, later ? " and you'll be sent a test file when one is ready. Installing it is at your own risk."
			: " and you'll be sent a test file. Installing it is at your own risk.")];
}

// The keys as buttons, for a drawing without them: MENU/OK, the arrows, BACK, then the pad
function keypad(press) {
	const key = (label, token, wide) => {
		const b = h("button", { type: "button", class: "bx-emu-key" + (wide ? " wide" : ""), "aria-label": label }, label);
		b.addEventListener("pointerdown", (e) => { e.preventDefault(); press(token); });
		return b;
	};
	return h("div", { class: "bx-emu-pad" },
		key("OK", "ok"), key("▲", "up"), key("Back", "back"),
		key("◀", "left"), key("▼", "down"), key("▶", "right"),
		...[..."123456789"].map((d) => key(d, d)), key("*", "quick"), key("0", "0"), key("#", "ctx"));
}

function render(radio) {
	const tree = TREES[radio?.flash?.board];
	if (!box) return;
	if (current?.tree === tree && current.radio?.id === radio?.id) return;
	current?.stop?.();
	current = { tree, radio };
	box.hidden = !tree;
	if (!tree) return box.replaceChildren();
	const start = h("button", { type: "button", class: "bx-btn bx-btn-main" }, "Start the emulator");
	box.replaceChildren(
		h("div", { class: "bx-emu-intro" },
			...heading(radio, picker ? `${radio.name} emulator` : `Try the ${radio.name} before you flash`),
			h("p", {}, "This runs the firmware's own screen code in your browser, with simulated radio traffic. Press keys, change the style, key up or take an incoming call. Nothing connects to a radio."),
			...devNote(radio),
			start, h("p", { class: "bx-emu-small" }, "About 2 MB to load. Keyboard: arrows, Enter, Esc, digits, space to talk.")));
	start.addEventListener("click", () => launch(tree, radio, start));
	// the Emulator page: once one radio was started, the next one picked starts at once
	if (picker && started) launch(tree, radio, start);
}

async function launch(tree, radio, start) {
	start.disabled = true;
	start.textContent = "Loading…";
	let mod;
	try {
		// the build's source commit (emulator.yml) on the addresses: a new build is fetched, never an old saved copy
		const v = (await (await fetch(new URL("static/emu/source.txt", base), { cache: "no-cache" })).text()).trim().slice(0, 12);
		const { default: createEmu } = await import(new URL(`static/emu/${tree}/emu.mjs?v=${v}`, base).href);
		mod = await createEmu({ locateFile: (f) => new URL(`static/emu/${tree}/${f}?v=${v}`, base).href });
	} catch (e) {
		start.disabled = false;
		start.textContent = "Start the emulator";
		start.after(h("p", { class: "bx-emu-small" }, "The emulator could not load. Try again in a moment."));
		return;
	}
	if (current?.tree !== tree || current.radio?.id !== radio.id) return;	// another radio was picked meanwhile
	const [dw, dh] = displaySize(radio);
	const geom = `${dw}x${dh}`;
	const run = (s) => mod.ccall("emu_run", "number", ["string"], [s]);
	let style = 0;
	if (!mod.ccall("emu_start", "number", ["string", "number"], [geom, STYLE_IDS[tree](style)])) return;
	const w = mod._emu_width(), hgt = mod._emu_height();
	const canvas = h("canvas", { width: w, height: hgt, class: "bx-emu-screen", role: "img", "aria-label": `${radio.name} screen` });
	const ctx = canvas.getContext("2d");
	const img = ctx.createImageData(w, hgt);
	const draw = () => {
		const p = mod._emu_frame();
		img.data.set(mod.HEAPU8.subarray(p, p + w * hgt * 4));
		ctx.putImageData(img, 0, 0);
	};
	const press = (token) => { run(token); draw(); };
	let talking = false;
	const talk = (on) => { if (on === talking) return; talking = on; body.classList.toggle("talking", on); press(on ? "pttdown" : "pttup"); };

	// The radio: its drawing (the one its install steps show), the live screen laid over the drawing's screen, and the
	// drawing's own keys (key-<name>) as the buttons
	const pic = PICTURES[radio.flash.board];
	const body = h("div", { class: "bx-emu-body" });
	const svgText = await (await fetch(new URL(pic.src, base))).text();
	body.innerHTML = svgText;
	const svg = body.querySelector("svg");
	svg.setAttribute("viewBox", pic.crop.join(" "));
	svg.removeAttribute("width");
	svg.removeAttribute("height");
	svg.setAttribute("aria-hidden", "true");
	const scr = svg.querySelector("#screen");
	const sx = +scr.getAttribute("x"), sy = +scr.getAttribute("y"), sw = +scr.getAttribute("width"), sh = +scr.getAttribute("height");
	const [vx, vy, vw, vh] = pic.crop;
	Object.assign(canvas.style, { left: `${((sx - vx) / vw) * 100}%`, top: `${((sy - vy) / vh) * 100}%`,
		width: `${(sw / vw) * 100}%`, height: `${(sh / vh) * 100}%` });
	body.style.aspectRatio = `${vw} / ${vh}`;
	// never taller than most of the window, so the whole radio is in view while it is used, and leaving room beside it
	// for the controls
	body.style.width = `min(${pic.width}px, calc(100vw - 205px), calc(62vh * ${vw} / ${vh}))`;
	canvas.classList.toggle("pixels", dw <= 160);
	body.append(canvas);
	for (const el of svg.querySelectorAll("[id^='key-']")) {
		const name = el.id.slice(4), token = (KEYMAP[radio.flash.board] || KEYMAP[tree])[name];
		if (!token) continue;
		el.classList.add("bx-key");
		if (token === "ptt") {
			el.addEventListener("pointerdown", (e) => { e.preventDefault(); el.setPointerCapture?.(e.pointerId); talk(true); });
			for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(ev, () => talk(false));
		} else {
			el.addEventListener("pointerdown", (e) => { e.preventDefault(); el.classList.add("down"); press(token); });
			for (const ev of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(ev, () => el.classList.remove("down"));
		}
	}
	// a radio whose drawing leaves the PTT out (the DM-32UV's shows its face only): a side key where the PTT sits
	if (!svg.querySelector("#key-ptt")) {
		const side = h("button", { type: "button", class: "bx-emu-sideptt", "aria-label": "Push to talk (hold)" }, "PTT");
		side.addEventListener("pointerdown", (e) => { e.preventDefault(); side.setPointerCapture(e.pointerId); talk(true); });
		for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) side.addEventListener(ev, () => talk(false));
		body.append(side);
	}

	// a drawing with no keys of its own (the DM-36's): the radio's keys as buttons under it
	const pad = svg.querySelector("[id^='key-']:not(#key-ptt)") ? null : keypad(press);

	const styleSel = h("select", { "aria-label": "Visual style" }, ...STYLES.map(([n], i) => h("option", { value: String(i) }, n)));
	styleSel.addEventListener("change", () => { style = Number(styleSel.value); mod._emu_style(STYLE_IDS[tree](style)); draw(); });
	const bar = h("div", { class: "bx-emu-bar" },
		h("label", { class: "bx-emu-style" }, "Style", styleSel),
		h("button", { type: "button", onclick: () => press("rx:9991234,91,g") }, "Incoming call"),
		h("button", { type: "button", onclick: () => press("rxend") }, "End call"),
		h("button", { type: "button", onclick: () => { mod.ccall("emu_start", "number", ["string", "number"], [geom, STYLE_IDS[tree](style)]); draw(); } }, "Reset"));
	const panel = h("div", { class: "bx-emu" }, body, ...(pad ? [pad] : []), bar,
		h("p", { class: "bx-emu-small" }, "Tap the radio's keys. Hold PTT to talk. On a computer: arrows, Enter, Esc, digits, * and #, space to talk. Sample stations are made up; the screen code is the firmware's."));
	box.replaceChildren(...heading(radio, `${radio.name} emulator`), ...devNote(radio), panel);
	started = true;

	const onKey = (e) => {
		if (!panel.isConnected || e.target.closest?.("select, input, textarea")) return;
		if (e.key === " ") { e.preventDefault(); if (!e.repeat) talk(true); return; }
		const token = KEYBOARD[e.key] || (/^[0-9]$/.test(e.key) ? e.key : null);
		if (token && canvas.getBoundingClientRect().bottom > 0) { e.preventDefault(); press(token); }
	};
	const onKeyUp = (e) => { if (e.key === " ") talk(false); };
	document.addEventListener("keydown", onKey);
	document.addEventListener("keyup", onKeyUp);
	// time passes for the radio while it is on screen: animations, timeouts, the end of a call
	let visible = true;
	const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
	io.observe(canvas);
	const timer = setInterval(() => { if (visible && !document.hidden) press("wait:150"); }, 150);
	draw();
	current.stop = () => { clearInterval(timer); io.disconnect(); document.removeEventListener("keydown", onKey); document.removeEventListener("keyup", onKeyUp); };
}

if (box) {
	document.addEventListener("bubble:radio", (e) => e.detail && render(e.detail));
	fetch(new URL("data/radios.json", base)).then((r) => r.json()).then((d) => {
		radios = d.radios.filter((x) => TREES[x.flash?.board]);
		if (current) return;
		const want = picker && /radio=([\w-]+)/.exec(location.hash)?.[1];
		render(radios.find((x) => x.id === want) || radios.find((x) => x.flash.board === box.dataset.bubbleEmu) || radios[0]);
	}).catch(() => {});
}
