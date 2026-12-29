// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capsule+ (W5ADH)
// Open File on a WaveX channel list: pick the zones to load, within what the radio holds.

import { register } from "./extensions.js";
import { isWavex, readWavex, loadWavex, zonesNeeded } from "../codeplug/wavex.js";
import { LIMITS } from "../codeplug/records.js";

register({
	async openText(f, name, api) {
		if (f.kind !== "csv" || !isWavex(f.text)) return false;
		pick(api, name, readWavex(f.text));
		return true;
	},
});

function pick(api, name, file) {
	const { t, h } = api;
	if (!file.channels) return api.say(t("editor.wavex.none", { name }), "bad");
	const everything = file.channels <= LIMITS.channels && zonesNeeded(file.zones) <= LIMITS.zones;
	const boxes = file.zones.map(() => h("input", { type: "checkbox", checked: everything }));
	const total = h("p", { class: "ed-wavex-total", role: "status" });
	const picked = () => file.zones.filter((z, i) => boxes[i].checked);
	let loadButton = null;
	const count = () => {
		const chosen = picked();
		const n = chosen.reduce((sum, z) => sum + z.rows.length, 0), zones = zonesNeeded(chosen);
		const over = n > LIMITS.channels || zones > LIMITS.zones;
		total.textContent = t("editor.wavex.total", { n, max: LIMITS.channels, zones, maxZones: LIMITS.zones });
		total.classList.toggle("over", over);
		if (loadButton) loadButton.disabled = over || !n;
	};
	const all = (on) => {
		for (const box of boxes) box.checked = on;
		count();
	};
	const skipped = file.skipped.mode + file.skipped.freq;
	const body = [
		h("p", {}, t("editor.wavex.help", { n: file.channels, zones: file.zones.length, max: LIMITS.channels })),
		skipped ? h("p", {}, t("editor.wavex.skipped", { n: skipped })) : null,
		file.shortened ? h("p", {}, t("editor.wavex.shortened", { n: file.shortened })) : null,
		h("div", { class: "ed-wavex-tools" }, api.button(t("editor.wavex.all"), () => all(true), { quiet: true }),
			api.button(t("editor.wavex.clear"), () => all(false), { quiet: true })),
		h("div", { class: "ed-wavex-list" }, ...file.zones.map((z, i) =>
			h("label", {}, boxes[i], h("span", {}, z.name), h("small", {}, String(z.rows.length))))),
		total,
	].filter(Boolean);
	const d = api.dialog(t("editor.wavex.title"), body, t("editor.wavex.load"), (close) => {
		const chosen = picked();
		close();
		let problems = [];
		api.change(t("editor.csv.undo", { name }), () => { problems = loadWavex(api.model, chosen); });
		const done = t("editor.wavex.done", { n: api.model.channels.length, zones: api.model.zones.length });
		api.say(done + (problems.length ? " " + t("editor.csv.with_problems", { n: problems.length }) : ""), problems.length ? "warn" : "ok");
	});
	loadButton = d.querySelector(".confirm-actions button:last-child");
	for (const box of boxes) box.addEventListener("change", count);
	count();
}
