import { Album } from "../models/album.model.js";
import { Song } from "../models/song.model.js";
import { previewCatalog } from "../preview.js";

const oldPages = "https://deepak-kapasia.github.io/Spotify-clone/";
const newPages = "https://deepak-kapasia.github.io/Soundlane/";

// Match each original value separately so edits to artwork or audio always win.
function migratePagesUrls(model, rows, fields) {
	return model.bulkWrite(rows.flatMap((row) => fields.map((field) => ({
		updateOne: {
			filter: { _id: row._id, [field]: row[field].replace(newPages, oldPages) },
			update: { $set: { [field]: row[field] } },
			timestamps: false,
		},
	}))));
}

function insertMissing(model, rows) {
	return model.bulkWrite(rows.map(({ _id, ...fields }) => ({
		updateOne: {
			filter: { _id },
			update: { $setOnInsert: fields },
			upsert: true,
			timestamps: false,
		},
	})));
}

export async function ensurePreviewCatalog(mediaBase) {
	const base = new URL(mediaBase);
	if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash)
		throw new Error("PREVIEW_BASE_URL must be a public HTTPS directory");
	const directory = base.href.replace(/\/?$/, "/");
	const { songs, albums } = previewCatalog(directory);
	await Promise.all([Song.init(), Album.init()]);
	await insertMissing(Song, songs);
	await insertMissing(Album, albums.map((album) => ({
		...album,
		songs: songs.filter((s) => s.albumId === album._id).map((s) => s._id),
	})));
	if (directory === newPages) {
		await migratePagesUrls(Song, songs, ["audioUrl", "imageUrl"]);
		await migratePagesUrls(Album, albums, ["imageUrl"]);
	}
}
