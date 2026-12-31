import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import express from "express";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from "jose";
import { io } from "socket.io-client";
import { Song } from "../src/models/song.model.js";
import { User } from "../src/models/user.model.js";
import { Message } from "../src/models/message.model.js";
import library, { Like } from "../src/routes/library.route.js";
import songs from "../src/routes/song.route.js";
import users from "../src/routes/user.route.js";
import auth from "../src/routes/auth.route.js";
import { initializeSocket } from "../src/lib/socket.js";
import { sessionVerifier } from "../src/middleware/auth.middleware.js";

const origin = "https://player.example",
	issuer = "https://accounts.example";
let mongo, server, sockets, url, alice, bob, bad, charlie, track;
before(async () => {
	const systemBinary = ["/opt/homebrew/bin/mongod", "/usr/bin/mongod", "/usr/local/bin/mongod"].find((p) =>
		existsSync(p),
	);
	if (!process.env.TEST_MONGO_LOCAL)
		mongo = await MongoMemoryServer.create({ binary: systemBinary ? { systemBinary } : {} });
	await mongoose.connect(mongo?.getUri() || "mongodb://127.0.0.1:27017", {
		dbName: "soundlane_test_" + randomUUID(),
	});
	await Like.init();
	await User.create(["alice", "bob"].map((id) => ({ clerkId: id, fullName: id, imageUrl: "/art/1.png" })));
	const fields = { duration: 15, imageUrl: "/art/1.png", audioUrl: "/previews/1.mp3" };
	[track] = await Song.create([
		{ ...fields, title: "Moon (Edit)", artist: "Oak" },
		{ ...fields, title: "Moon", artist: "Cedar" },
	]);
	const { publicKey, privateKey } = await generateKeyPair("RS256");
	const keys = createLocalJWKSet({ keys: [await exportJWK(publicKey)] });
	const sign = (sub, azp = origin) =>
		new SignJWT({ sub, azp, sid: "sess_test", iss: issuer })
			.setProtectedHeader({ alg: "RS256" })
			.setIssuedAt()
			.setExpirationTime("2m")
			.setNotBefore("0s")
			.sign(privateKey);
	[alice, bob, bad] = await Promise.all([sign("alice"), sign("bob"), sign("alice", "https://other.example")]);
	charlie = await sign("charlie");
	const app = express();
	const verifySession = sessionVerifier({ issuer, origin, keys });
	app.locals.verifySession = verifySession;
	app.use(express.json());
	app.use("/library", library);
	app.use("/songs", songs);
	app.use("/auth", auth);
	app.use("/users", users);
	server = createServer(app);
	app.locals.io = sockets = initializeSocket(server, { origin, verifySession });
	server.listen(0, "127.0.0.1");
	await once(server, "listening");
	url = "http://127.0.0.1:" + server.address().port;
});
after(async () => {
	await sockets?.close();
	if (mongoose.connection.name?.startsWith("soundlane_test_")) await mongoose.connection.dropDatabase();
	await mongoose.disconnect();
	await mongo?.stop();
});
const request = (path, token, method = "GET") =>
	fetch(url + path, { method, headers: token ? { Authorization: "Bearer " + token } : {} });
test("MongoDB search treats punctuation literally and rejects nested filters", async () => {
	assert.equal((await (await request("/songs/search?q=%28edit%29")).json()).total, 1);
	assert.equal((await (await request("/songs/search?q=.*")).json()).total, 0);
	assert.equal((await request("/songs/search?q[x]=value")).status, 400);
	assert.equal((await request("/songs")).status, 401);
});
test("likes are private and duplicate writes are idempotent", async () => {
	const path = "/library/" + track.id;
	assert.equal((await request("/auth/callback", null, "POST")).status, 401);
	assert.equal((await request(path, bad, "PUT")).status, 401);
	assert.equal((await request(path, "invalid", "PUT")).status, 401);
	assert.equal((await request("/library/foo", alice, "PUT")).status, 400);
	assert.equal((await request("/library/000000000000000000000001", alice, "PUT")).status, 404);
	const writes = await Promise.all(Array.from({ length: 5 }, () => request(path, alice, "PUT")));
	assert.ok(writes.every((r) => r.status === 204));
	assert.equal(await Like.countDocuments(), 1);
	assert.deepEqual(await (await request("/library", bob)).json(), []);
	assert.equal((await request(path, bob, "DELETE")).status, 204);
	assert.equal((await (await request("/library", alice)).json())[0]._id, track.id);
	for (let i = 0; i < 2; i++) assert.equal((await request(path, alice, "DELETE")).status, 204);
	assert.equal(await Like.countDocuments(), 0);
});
test(
	"socket sessions own their messages and stay online until the last tab closes",
	{ timeout: 12000 },
	async (t) => {
		function client(token) {
			const socket = io(url, { auth: { token }, transports: ["websocket"], forceNew: true, reconnection: false });
			t.after(() => socket.disconnect());
			return socket;
		}
		const [err] = await once(client(bad), "connect_error");
		assert.match(err.message, /Sign in/);
		const a = client(alice);
		await once(a, "users_online");
		const second = client(alice);
		await once(second, "users_online");
		const b = client(bob);
		const [ids] = await once(b, "users_online");
		assert.deepEqual(ids.sort(), ["alice", "bob"]);
		const activity = once(b, "activity_updated");
		a.emit("update_activity", { userId: "bob", activity: "Playing Moon" });
		assert.deepEqual((await activity)[0], { userId: "alice", activity: "Playing Moon" });
		a.disconnect();
		const received = once(b, "receive_message");
		second.emit("send_message", { senderId: "bob", receiverId: "bob", content: "  hello  " });
		const [msg] = await received;
		assert.equal(msg.senderId, "alice");
		assert.equal(msg.content, "hello");
		const rejected = once(second, "message_error");
		second.emit("send_message", { receiverId: "bob", content: "  " });
		await rejected;
		assert.equal(await Message.countDocuments(), 1);
		const offline = once(b, "user_disconnected");
		second.disconnect();
		assert.deepEqual(await offline, ["alice"]);
	},
);

test("the Atlas catalog can be provisioned twice without duplicating tracks or overwriting edits", async () => {
	const { ensurePreviewCatalog } = await import("../src/seeds/preview.js");
	const { Album } = await import("../src/models/album.model.js");
	const oldBase = "https://deepak-kapasia.github.io/Spotify-clone/";
	const base = "https://deepak-kapasia.github.io/Soundlane/";
	await assert.rejects(ensurePreviewCatalog("http://example.org/"));
	const originalCount = await Song.countDocuments();
	await ensurePreviewCatalog(oldBase);
	const first = await Song.findOne({ title: "Afterglow" });
	assert.equal(first.audioUrl, oldBase + "previews/1.mp3");
	first.artist = "Edited artist";
	await first.save();
	const customArt = "https://example.org/edited.png";
	await Song.updateOne({ title: "Slow Motion" }, { $set: { imageUrl: customArt } });
	await ensurePreviewCatalog(base);
	await ensurePreviewCatalog(base);
	const updated = await Song.findById(first.id);
	assert.equal(updated.artist, "Edited artist");
	assert.equal(updated.audioUrl, base + "previews/1.mp3");
	assert.equal(updated.imageUrl, base + "art/1.png");
	assert.equal(await Song.countDocuments(), originalCount + 8);
	assert.equal(await Album.countDocuments(), 2);
	const album = await Album.findById(first.albumId).populate("songs");
	assert.equal(album.imageUrl, base + "art/1.png");
	assert.equal(album.songs[1].imageUrl, customArt);
	assert.equal(album.songs[1].audioUrl, base + "previews/2.mp3");
	assert.equal(album.songs.length, 4);
	assert.equal(album.songs[0].id, first.id);
	const results = await (await request("/songs/search?album=" + album.id + "&q=cedar")).json();
	assert.equal(results.total, 1);
	assert.equal(results.items[0].title, "Slow Motion");
});

test("signed-in devices refresh likes privately and cannot read another listener’s conversations", { timeout: 10000 }, async (t) => {
	const connect = async (token) => {
		const client = io(url, { transports: ["websocket"], auth: { token }, forceNew: true });
		t.after(() => client.disconnect());
		await once(client, "users_online");
		return client;
	};
	const a = await connect(alice);
	const otherDevice = await connect(alice);
	const b = await connect(bob);
	let leaked = false;
	b.on("library_changed", () => { leaked = true; });
	const changed = once(otherDevice, "library_changed");
	const path = "/library/" + track.id;
	assert.equal((await request(path, alice, "PUT")).status, 204);
	await changed;
	assert.equal((await (await request("/library", alice)).json())[0]._id, track.id);
	const removed = once(otherDevice, "library_changed");
	await request(path, alice, "DELETE");
	await removed;
	assert.equal(leaked, false);
	const [profile, repeat] = await Promise.all([1,2].map(async () => (await request("/auth/callback", charlie, "POST")).json()));
	assert.equal(profile.fullName, repeat.fullName);
	assert.match(profile.fullName, /^Listener [0-9A-F]{8}$/);
	const message = { receiverId: "bob", content: "saved on both devices" };
	assert.deepEqual(await a.timeout(2500).emitWithAck("send_message", message), { ok: true });
	assert.equal((await (await request("/users/messages/alice", bob)).json()).at(-1).content, message.content);
	assert.deepEqual(await (await request("/users/messages/alice", charlie)).json(), []);
	assert.equal((await request("/users/messages/alice")).status, 401);
	const wrong = await fetch(url+"/library", {headers: { Origin:"https://wrong.example", Authorization:"Bearer "+alice }});
	assert.equal(wrong.status,401);
});
