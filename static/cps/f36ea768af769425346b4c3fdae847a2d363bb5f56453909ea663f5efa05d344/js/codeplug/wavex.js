// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capsule+ (W5ADH)
// A WaveX channel list (one CSV, a zone per row) turned into the editor's own tables, for the zones picked.

import { parse, stringify, importTable } from "./csv.js";
import { LIMITS } from "./records.js";
import { listenBand, remove } from "./model.js";

const NAME = LIMITS.name;
const MODES = new Set(["fm", "nfm", "dmr", "am", "ysf", "c4fm", "d-star", "dstar", "nxdn", "p25", "dpmr", "m17"]);
// WaveX columns passed straight to the editor's column of the same meaning
const PASS = [["rx tone", "RX Tone"], ["tx tone", "TX Tone"], ["nac", "RX NAC"], ["tx nac", "TX NAC"], ["ran", "RX RAN"],
	["tx ran", "TX RAN"], ["can", "M17 CAN"], ["rx dg-id", "RX DG-ID"]];
const HEADERS = ["zone", "name", "rx mhz", "tx mhz", "mode"];

const headOf = (row) => row.map((v) => v.replace(/^\uFEFF/, "").trim().toLowerCase());

export function isWavex(text) {
	const head = headOf(parse(text.replace(/^(\s*\n)+/, ""))[0] || []);
	return HEADERS.every((h) => head.includes(h));
}

// {zones: [{name, rows: [{column: value}]}], channels, skipped: {mode, freq}, shortened}
export function readWavex(text) {
	const rows = parse(text.replace(/^(\s*\n)+/, ""));
	const head = headOf(rows[0]);
	const zones = new Map();
	const skipped = { mode: 0, freq: 0 };
	let shortened = 0, channels = 0;
	for (const cells of rows.slice(1)) {
		if (cells.every((v) => !v.trim())) continue;
		const r = Object.fromEntries(head.map((h, i) => [h, (cells[i] ?? "").trim()]));
		const mode = r.mode.toLowerCase() || "fm";
		if (!MODES.has(mode)) { skipped.mode++; continue; }
		const mhz = Number(r["rx mhz"].replace(",", "."));
		if (!(mhz >= 66 && mhz <= 520)) { skipped.freq++; continue; }
		r.mode = mode;
		if (r.name.length > NAME) shortened++;
		r.name = (r.name || r["rx mhz"]).slice(0, NAME).trim();
		const zone = r.zone || "WaveX";
		if (!zones.has(zone)) zones.set(zone, []);
		zones.get(zone).push(r);
		channels++;
	}
	return { zones: [...zones].map(([name, list]) => ({ name, rows: list })), channels, skipped, shortened };
}

// How many radio zones the picked zones take once those over the zone size are split
export const zonesNeeded = (picked) => picked.reduce((n, z) => n + Math.ceil(z.rows.length / LIMITS.zoneChannels), 0);

function zoneName(name, part, used) {
	for (let n = part; ; n = (n || 1) + 1) {
		const tail = n ? ` ${n}` : "";
		const out = name.slice(0, NAME - tail.length).trim() + tail;
		if (!used.has(out)) { used.add(out); return out; }
	}
}

// The four tables, as [table, csv text] in import order
export function wavexTables(picked) {
	const contacts = new Map(), lists = new Map(), channels = [], zones = [], used = new Set();
	const contact = (id, call) => {
		if (!/^\d+$/.test(id) || Number(id) < 1 || Number(id) > 0xFFFFFF) return "";
		const priv = call.toLowerCase() === "private";
		const name = id === "9990" && priv ? "Parrot 9990" : `${priv ? "ID" : "TG"} ${id}`;
		contacts.set(name, [id, priv ? "Private" : "Group"]);
		return name;
	};
	let number = 0;
	for (const zone of picked) {
		const size = LIMITS.zoneChannels;
		for (let at = 0; at < zone.rows.length; at += size) {
			const members = [];
			for (const r of zone.rows.slice(at, at + size)) {
				members.push(`#${++number}`);
				const rx = r["rx mhz"], txText = r["tx mhz"] || "";
				const receiveOnly = txText === "0" || listenBand(Number(rx.replace(",", ".")) * 1e6) !== null;
				const dmr = r.mode === "dmr";
				const tx = dmr && r["tg / id"] ? contact(r["tg / id"], r.call || "") : "";
				let list = "";
				if (dmr && r["rx list name"]) {
					list = r["rx list name"].slice(0, NAME).trim();
					const members = lists.get(list) || new Set();
					for (const id of (r["rx list talk groups"] || "").split(/[\s|;]+/)) {
						const name = contact(id, "Group");
						if (name && members.size < LIMITS.rxListContacts) members.add(name);
					}
					if (members.size) lists.set(list, members);
					else list = "";
				}
				channels.push([number, r.name, r.mode === "nfm" ? "FM" : r.mode, rx, !txText || txText === "0" ? rx : txText,
					r.power || "High", r.wide?.toUpperCase() === "W" ? "25" : "12.5", dmr ? r.cc : "", dmr ? r.ts : "", tx, list,
					receiveOnly ? "Yes" : "No", dmr ? r["my id"] || "" : "", ...PASS.map(([from]) => r[from] || "")]);
			}
			zones.push([zoneName(zone.name, zone.rows.length > size ? at / size + 1 : 0, used), members.join("|")]);
		}
	}
	return [
		["contacts", stringify([["Number", "Name", "ID", "Call Type"], ...[...contacts].map(([n, [id, call]], i) => [i + 1, n, id, call])])],
		["rxLists", stringify([["Number", "Name", "Contacts"], ...[...lists].map(([n, m], i) => [i + 1, n, [...m].join("|")])])],
		["channels", stringify([["Number", "Name", "Mode", "RX Frequency (MHz)", "TX Frequency (MHz)", "Power", "Bandwidth (kHz)",
			"Color Code", "Timeslot", "TX Contact", "RX Group List", "RX Only", "DMR ID", ...PASS.map(([, to]) => to)], ...channels])],
		["zones", stringify([["Name", "Channels"], ...zones])],
	];
}

// Replaces the model's contacts, RX lists, channels and zones with the picked zones. Returns the import problems.
export function loadWavex(m, picked) {
	for (const table of ["zones", "channels", "rxLists", "contacts"]) remove(m, table, [...m[table]]);
	return wavexTables(picked).flatMap(([table, text]) => importTable(m, text, table).problems.map((p) => ({ ...p, table })));
}
