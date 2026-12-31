import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { demoApp } from "../backend/src/demo.js";

// Read the same SQLite catalog used by the Docker demo without connecting to any external services.
const app = demoApp();
const server = app.listen(0, "127.0.0.1");
const output = new URL("../.pages/", import.meta.url);
const assets = new URL("../frontend/public/", import.meta.url);
try {
	await once(server, "listening");
	const read = async (path) => {
		const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/" + path);
		if (!response.ok) throw new Error("Could not export " + path);
		return response.json();
	};
	const albums = await read("albums");
	const songs = [];
	let page = 1;
	while (page) {
		const data = await read("songs/search?limit=40&page=" + page);
		songs.push(...data.items);
		page = data.nextPage;
	}
	if (!songs.length || !albums.length) throw new Error("Empty guest catalog");
	const files = new Set(["mark.svg", "art/sky.png"]);
	function media(url) {
		if (!/^\/(art\/\d+\.png|previews\/\d+\.mp3)$/.test(url)) throw new Error("Unexpected preview asset");
		files.add(url.slice(1));
		return "." + url;
	}
	for (const item of [...albums, ...songs]) item.imageUrl = media(item.imageUrl);
	for (const song of songs) song.audioUrl = media(song.audioUrl);
	for (const dir of ["art", "previews"]) await mkdir(new URL(dir, output), { recursive: true });
	for (const file of files) await copyFile(new URL(file, assets), new URL(file, output));
	await writeFile(new URL("albums.json", output), JSON.stringify(albums));
	await writeFile(new URL("songs.json", output), JSON.stringify(songs));
	console.log("Exported", songs.length, "tracks and", albums.length, "albums");
} finally {
	server.close();
	app.locals.close();
}
