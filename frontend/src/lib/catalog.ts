import type { Album, Song } from "@/types";
import { axiosInstance } from "./axios";
import { assetBase, isPages } from "./config";

export type TrackPage = { items: Song[]; total: number; nextPage: number | null };
type Query = { q: string; album?: string; page: number; limit: number; sort: "newest" | "title" };

export async function getAlbums(signal: AbortSignal) {
	const path = isPages ? "albums.json" : "/albums";
	return (await axiosInstance.get<Album[]>(path, { signal })).data;
}

// Pages serves a snapshot of the guest catalog. Keep search local after its first successful load.
let snapshot: Song[] | undefined;
export async function searchSongs(params: Query, signal: AbortSignal): Promise<TrackPage> {
	if (!isPages) return (await axiosInstance.get<TrackPage>("/songs/search", { params, signal })).data;
	snapshot ??= (await axiosInstance.get<Song[]>("songs.json", { signal })).data;
	const { q, album, page, limit, sort } = params;
	const term = q.toLowerCase();
	const matches = snapshot.filter((song) =>
		(!album || song.albumId === album) &&
		(song.title.toLowerCase().includes(term) || song.artist.toLowerCase().includes(term))
	);
	if (sort === "title") matches.sort((a, b) => a.title.localeCompare(b.title) || a._id.localeCompare(b._id));
	const end = page * limit;
	return { items: matches.slice(end - limit, end), total: matches.length, nextPage: end < matches.length ? page + 1 : null };
}

export function spotlightArt(cover: string) {
	return cover === (isPages ? "./art/1.png" : "/art/1.png") ? assetBase + "art/sky.png" : cover;
}
