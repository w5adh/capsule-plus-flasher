// SPDX-License-Identifier: MIT
// DM-32 channels 1025-4096 (firmware feature CH4096): the editor against a simulated radio
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = new URL("../codeplug/index.html", import.meta.url);
const html = readFileSync(page, "utf8");
const entry = new URL(html.match(/<script type="module" src="([^"]+\/js\/editor\/app\.js[^"]*)"/)[1], page);
const load = (path) => import(new URL("../codeplug/" + path, entry));
const { CpsSerial } = await load("transport.js");
const { FakeCpsRadio } = await load("fakecps.js");
const { empty, encode, decode, newChannel } = await load("model.js");
const { fromBytes, saveBytes } = await import(new URL("files.js", entry));
const { radios } = JSON.parse(readFileSync(new URL("../data/radios.json", import.meta.url), "utf8"));

const chan = (n) => newChannel({ number: n, name: `CH ${n}`, rxHz: 144000000 + n * 500, txHz: 144000000 + n * 500 });
const model = (...numbers) => {
	const m = empty();
	m.channels.push(...numbers.map(chan));
	return m;
};
const summary = (image) => decode(image).channels.map((c) => [c.number, c.name, c.rxHz]);
const want = (numbers) => numbers.map((n) => [n, `CH ${n}`, 144000000 + n * 500]);
const EXT = 0xFC0000;	// the flash address of the area above 1024
const ALL = Array.from({ length: 4096 }, (_, i) => i + 1);

async function radio(features, image = encode(model(1, 129)).bytes) {
	const fake = new FakeCpsRadio({ board: "DM-32UV", base: 0x700000, end: 0xF00000, cable: true, image, features, radioInfo: true });
	const transport = new CpsSerial(fake.stream(), { cable: true });
	await transport.identify(radios);
	return { fake, transport };
}
async function put(transport, image) {
	const have = await transport.read({ iddb: false });
	const sent = await transport.write(image, have);
	await transport.verify(image, sent.plan);
	return transport.read({ iddb: false });
}
// The radio's codeplug with its channels replaced
function edit(have, numbers) {
	const m = decode(have);
	m.channels.length = 0;
	m.channels.push(...numbers.map(chan));
	return encode(m);
}

test("4096 channels write, verify and read back; then back down", async (t) => {
	const { fake, transport } = await radio("FM,DMR,CH4096");
	t.after(() => transport.close());
	let have = await transport.read({ iddb: false });
	have = await put(transport, edit(have, ALL));
	assert.deepEqual(summary(have), want(ALL));
	// a saved file holds them too
	assert.deepEqual(summary(fromBytes(saveBytes(have), "dm32").image), want(ALL));
	// fewer again: the high ones are gone from the radio
	have = await put(transport, edit(have, [1, 2, 3000]));
	assert.deepEqual(summary(have), want([1, 2, 3000]));
	have = await put(transport, edit(have, [1, 2]));
	assert.deepEqual(summary(have), want([1, 2]));
});

test("a codeplug built from nothing clears the radio's high channels", async (t) => {
	const { transport } = await radio("FM,DMR,CH4096");
	t.after(() => transport.close());
	let have = await transport.read({ iddb: false });
	await put(transport, edit(have, [1, 4096]));
	have = await put(transport, encode(model(7)));
	assert.deepEqual(summary(have), want([7]));
});

test("up to 1024 channels, nothing is written above the old area", async (t) => {
	const { fake, transport } = await radio("FM,DMR,CH4096");
	t.after(() => transport.close());
	const have = await transport.read({ iddb: false });
	const numbers = ALL.slice(0, 1024);
	assert.deepEqual(summary(await put(transport, edit(have, numbers))), want(numbers));
	assert.equal(fake.writes.filter(([a]) => a >= EXT).length, 0);
});

test("firmware without CH4096 refuses channels above 1024", async (t) => {
	const { fake, transport } = await radio("FM,DMR");
	t.after(() => transport.close());
	const have = await transport.read({ iddb: false });
	await assert.rejects(transport.plan(edit(have, [1, 1025]), have), /channels_too_many/);
	await assert.rejects(transport.write(edit(have, [1, 1025]), have), /channels_too_many/);
	assert.equal(fake.writes.length, 0);
});

test("a saved file opens again as a codeplug, and stays small without high channels", async () => {
	const { openFile } = await import(new URL("files.js", entry));
	const high = encode(model(1, 1025, 4096));
	const bytes = saveBytes(high);
	const file = await openFile("x.bin", bytes);
	assert.equal(file.kind, "image");
	assert.deepEqual(summary(file.image), want([1, 1025, 4096]));
	// emptied again: the file is the usual size
	const m = decode(file.image);
	m.channels.length = 1;
	assert.equal(saveBytes(encode(m)).length, saveBytes(encode(model(1))).length);
});

test("channel modes above 1024 survive a write", async (t) => {
	const { setKind } = await load("channelmodes.js");
	const { transport } = await radio("FM,DMR,CH4096,P25,NXDN,YSF,DSTAR,M17");
	t.after(() => transport.close());
	const have = await transport.read({ iddb: false });
	const m = decode(have);
	m.channels.length = 0;
	m.channels.push(chan(2000));
	setKind(m, m.channels[0], 6);
	const before = decode(encode(m)).channels[0];
	const after = decode(await put(transport, encode(m))).channels[0];
	assert.equal(after.number, 2000);
	assert.deepEqual([after.kind, after.mode, after.modeTag], [before.kind, before.mode, before.modeTag]);
});
