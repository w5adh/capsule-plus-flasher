// SPDX-License-Identifier: MIT
// Copyright (c) 2026 W5ADH
// The install counters for Capsule and Capsule+: one Cloudflare Worker with one KV namespace bound as COUNT (the
// capsule-counter Worker). Each web flasher adds one after every install that finishes (POST /hit for Capsule,
// POST /plus/hit for Capsule+, from the sites' own pages only); each home page shows its total (GET /count,
// GET /plus/count). It keeps numbers only: the two totals and, for each radio model, how many installs it had
// (?model=dm32, kept as "plus:model:dm32"). No IP address or anything else about who installed. The per-model
// numbers are served by no address: read them in the Cloudflare dashboard, in the KV namespace.
const SITE = "https://w5adh.github.io";
const KEYS = { "": "installs", "/plus": "plus_installs" };
export default {
	async fetch(request, env) {
		const url = new URL(request.url);
		const headers = { "Access-Control-Allow-Origin": SITE, "Access-Control-Allow-Methods": "GET, POST",
			"Content-Type": "application/json", "Cache-Control": "no-store" };
		const answer = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
		if (request.method === "OPTIONS") return new Response(null, { headers });
		const m = url.pathname.match(/^(\/plus)?\/(count|hit)$/);
		if (!m) return answer({ error: "not found" }, 404);
		const key = KEYS[m[1] || ""];
		const installs = async () => parseInt((await env.COUNT.get(key)) || "0", 10) || 0;
		if (m[2] === "count" && request.method === "GET")
			return answer({ installs: await installs() });
		if (m[2] === "hit" && request.method === "POST") {
			if (request.headers.get("Origin") !== SITE) return answer({ error: "not from the flasher" }, 403);
			const n = (await installs()) + 1;
			await env.COUNT.put(key, String(n));
			const model = url.searchParams.get("model") || "";
			if (/^[a-z0-9-]{1,24}$/.test(model)) {
				const k = `${m[1] ? "plus" : "capsule"}:model:${model}`;
				await env.COUNT.put(k, String((parseInt((await env.COUNT.get(k)) || "0", 10) || 0) + 1));
			}
			return answer({ installs: n });
		}
		return answer({ error: "not found" }, 404);
	},
};
