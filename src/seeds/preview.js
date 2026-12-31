import { Album } from "../models/album.model.js";
import { Song } from "../models/song.model.js";
import { previewCatalog } from "../preview.js";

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
	const { songs, albums } = previewCatalog(base.href.replace(/\/?$/, "/"));
	await Promise.all([Song.init(), Album.init()]);
	await insertMissing(Song, songs);
	await insertMissing(Album, albums.map((album) => ({
		...album,
		songs: songs.filter((s) => s.albumId === album._id).map((s) => s._id),
	})));
}
