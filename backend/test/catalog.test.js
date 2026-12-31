import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import { demoApp } from "../src/demo.js";

test("the preview exposes paginated, read-only music discovery and seekable previews", async (t) => {
	// Test HTTP range handling even before Vite has built the web client.
	const app = demoApp(fileURLToPath(new URL("../../frontend/public", import.meta.url)));
	const server = app.listen(0, "127.0.0.1");
	await once(server, "listening");
	t.after(() => {
		server.close();
		app.locals.close();
	});
	const get = (path, opts) => fetch("http://127.0.0.1:" + server.address().port + path, opts);
	const search = async (suffix) => (await get("/api/songs/search" + suffix)).json();
	const first = await search("?limit=6");
	const last = await search("?limit=6&page=2");
	assert.equal(first.total, 8);
	assert.equal(first.nextPage, 2);
	assert.equal(last.nextPage, null);
	const all = [...first.items, ...last.items];
	assert.equal(new Set(all.map((t) => t._id)).size, 8);
	const albums = await (await get("/api/albums")).json();
	assert.equal((await search("?q=cedar")).total, 2);
	assert.equal((await search("?q=%25")).total, 0);
	assert.equal((await search("?q=%27%20OR%201%3D1")).total, 0);
	assert.equal((await search("?q=cedar&album=" + albums[0]._id)).total, 1);
	assert.deepEqual(
		(await search("?sort=title")).items.map((t) => t.title),
		all.map((t) => t.title).sort(),
	);
	for (const param of ["limit=41", "page=0", "q=x&q=y", "sort=unsafe", "album=xyz", "q=" + "a".repeat(81)])
		assert.equal((await get("/api/songs/search?" + param)).status, 400);
	assert.equal((await get("/api/admin/songs", { method: "POST" })).status, 404);
	for (const song of all) {
		const audio = await get(song.audioUrl, { headers: { Range: "bytes=0-31" } });
		assert.equal(audio.status, 206);
		assert.match(audio.headers.get("Content-Type"), /audio\/mpeg/);
		assert.equal((await audio.arrayBuffer()).byteLength, 32);
		assert.equal((await get(song.imageUrl, { method: "HEAD" })).status, 200);
	}
});
