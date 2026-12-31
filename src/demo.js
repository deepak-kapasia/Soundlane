import express from "express";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { searchRoute } from "./catalog.js";

import { previewCatalog } from "./preview.js";

export function demoApp(root = fileURLToPath(new URL("../../frontend/dist", import.meta.url))) {
	const app = express();
	const db = new DatabaseSync(":memory:");
	const { songs, albums } = previewCatalog();
	db.exec(`
		CREATE TABLE tracks (
			_id TEXT PRIMARY KEY, title TEXT NOT NULL, artist TEXT NOT NULL,
			albumId TEXT NOT NULL, duration INTEGER NOT NULL CHECK (duration > 0),
			imageUrl TEXT NOT NULL, audioUrl TEXT NOT NULL, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
		) STRICT;
		CREATE INDEX by_album ON tracks(albumId, createdAt DESC, _id DESC);
		CREATE INDEX recent ON tracks(createdAt DESC, _id DESC);
		CREATE INDEX by_title ON tracks(title, _id);
		BEGIN;
	`);
	const insert = db.prepare("INSERT INTO tracks VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
	for (const song of songs) {
		insert.run(song._id, song.title, song.artist, song.albumId, song.duration,
			song.imageUrl, song.audioUrl, song.createdAt, song.updatedAt);
	}
	db.exec("COMMIT");
	app.locals.close = () => db.close();
	app.disable("x-powered-by");
	app.get("/api/health", (_, res) => res.json({ status: "ok", mode: "demo" }));
	app.get("/api/albums", (_, res) => res.json(albums));
	app.get("/api/albums/:id", (req, res) => {
		const album = albums.find((a) => a._id === req.params.id);
		if (!album) return res.sendStatus(404);
		const songs = db
			.prepare("SELECT * FROM tracks WHERE albumId = ? ORDER BY createdAt DESC, _id DESC")
			.all(album._id);
		res.json({ ...album, songs });
	});
	app.get(
		"/api/songs/search",
		searchRoute(({ q, album, limit, page, sort }) => {
			const where = [];
			const args = [];
			if (album) {
				where.push("albumId = ?");
				args.push(album);
			}
			if (q) {
				where.push("(instr(lower(title), lower(?)) > 0 OR instr(lower(artist), lower(?)) > 0)");
				args.push(q, q);
			}
			const from = " FROM tracks" + (where.length ? " WHERE " + where.join(" AND ") : "");
			const order = sort === "title" ? "title, _id" : "createdAt DESC, _id DESC";
			const { total } = db.prepare("SELECT count(*) AS total" + from).get(...args);
			const items = db
				.prepare("SELECT *" + from + " ORDER BY " + order + " LIMIT ? OFFSET ?")
				.all(...args, limit, (page - 1) * limit);
			return { items, total };
		}),
	);
	app.use("/api", (_, res) => res.status(404).json({ message: "Unavailable in preview" }));
	app.use(express.static(root));
	app.get("*", (_, res) => res.sendFile(resolve(root, "index.html")));
	return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const port = Number(process.env.PORT || 4176);
	demoApp().listen(port, process.env.HOST || "127.0.0.1", () => console.log("Soundlane on port", port));
}
