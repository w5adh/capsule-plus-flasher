// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capsule+ (W5ADH)
// Stuck radio report: the debug link views a stuck radio still answers (core, tasks, storage, watchdog), then a crash
// on purpose (DL_CMD_CRASH test TRAP, debuglink.md 3.19). Its record keeps where every task was at that moment
// (crash_capture.c: each task's saved PC), and the radio restarts; the record and the restart cause are read after.
import { Link, SerialStream, serialApi, serialSupported } from "../static/js/flasher/link.js?v=c16ffd9bbf";

const CMD_GET_VIEW = 0x09, CMD_CRASH = 0x1B, CMD_VERSION = 0x02;
const OP_TEST = 1, TEST_TRAP = 1, TOKEN = 0x48535243;
const SECTIONS = { core: 0, channel: 1, storage: 9, tasks: 20, crash: 21, watchdog: 22, reset: 23 };
const $ = (id) => document.getElementById(id);
const st = $("st"), out = $("out");
let report = "";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (t) => { st.textContent = t; };

async function view(link, name) {
	try {
		const p = await link.request(CMD_GET_VIEW, new Uint8Array([SECTIONS[name]]));
		return new TextDecoder().decode(p.subarray(5)).trim();
	} catch (e) {
		return `(${name}: ${e.message})`;
	}
}

async function version(link) {
	try {
		return new TextDecoder().decode(await link.request(CMD_VERSION)).replace(/\0/g, "").trim();
	} catch (e) {
		return `(version: ${e.message})`;
	}
}

$("go").addEventListener("click", async () => {
	if (!serialSupported()) { say("This browser can't talk to the radio. Use Chrome or Edge on a computer."); return; }
	let stream;
	$("go").disabled = true;
	const parts = [`Capsule+ stuck radio report, ${new Date().toISOString()}`];
	try {
		say("Choose the radio's port…");
		const port = await serialApi().requestPort();
		stream = await SerialStream.open(port);
		let link = new Link(stream, { timeout: 2500 });
		say("Reading the stuck radio…");
		parts.push("== version\n" + await version(link));
		for (const n of ["core", "channel", "tasks", "storage", "watchdog"])
			parts.push(`== before: ${n}\n` + await view(link, n));
		say("Recording where it is stuck. The radio restarts now…");
		const tok = new Uint8Array([OP_TEST, TEST_TRAP, TOKEN & 255, (TOKEN >> 8) & 255, (TOKEN >> 16) & 255, (TOKEN >>> 24) & 255]);
		try {
			await link.request(CMD_CRASH, tok);
			parts.push("== crash test: accepted");
		} catch (e) {
			parts.push(`== crash test: ${e.message}`);
		}
		await stream.close();
		stream = null;
		say("Waiting for the radio to start again…");
		await sleep(12000);
		for (let tries = 0; tries < 10 && !stream; tries++) {
			try {
				stream = await SerialStream.open(port);
			} catch (e) {
				await sleep(2000);
			}
		}
		if (!stream) throw new Error("the port didn't come back");
		link = new Link(stream, { timeout: 2500 });
		for (let tries = 0; tries < 15; tries++) {
			const v = await version(link);
			if (!v.startsWith("(")) break;
			await sleep(1000);
		}
		for (const n of ["crash", "reset", "core"])
			parts.push(`== after: ${n}\n` + await view(link, n));
		say("Done. Copy or download the report and send it to W5ADH.");
	} catch (e) {
		parts.push(`== stopped: ${e.message}`);
		say(`Stopped: ${e.message}. Whatever was read is below.`);
	} finally {
		if (stream) await stream.close().catch(() => {});
		report = parts.join("\n\n") + "\n";
		out.textContent = report;
		out.hidden = false;
		$("copy").disabled = $("dl").disabled = false;
		$("go").disabled = false;
	}
});

$("copy").addEventListener("click", async () => {
	try { await navigator.clipboard.writeText(report); say("Copied."); } catch { say("Couldn't copy: select the text below instead."); }
});

$("dl").addEventListener("click", () => {
	const url = URL.createObjectURL(new Blob([report], { type: "text/plain" }));
	Object.assign(document.createElement("a"), { href: url, download: `capsule-plus-stuck-${Date.now()}.txt` }).click();
	setTimeout(() => URL.revokeObjectURL(url), 10000);
});
