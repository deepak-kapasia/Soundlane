import axios from "axios";
import type { Album, Song } from "@/types";
import { axiosInstance } from "./axios";
import { assetBase, isPages } from "./config";

export type TrackPage = { items: Song[]; total: number; nextPage: number | null };
type Query = { q: string; album?: string; page: number; limit: number; sort: "newest" | "title" };

const pagesApi = import.meta.env.VITE_CATALOG_URL;
let retryAt = 0;

// Only the guest player may fall back to public files. Never substitute them for private API data.
async function catalogRequest<T>(path: string, signal: AbortSignal, params?: Query): Promise<T | null> {
	if (!isPages) return (await axiosInstance.get<T>(path, { params, signal })).data;
	if (!pagesApi || Date.now() < retryAt) return null;
	try {
		const response = await axiosInstance.get<T>(path, { baseURL: pagesApi, params, signal, timeout: 2000 });
		if (!String(response.headers["content-type"]).includes("application/json")) return null;
		return response.data;
	} catch (error) {
		if (signal.aborted) throw error;
		// Don't delay every keystroke while the free API instance is starting.
		retryAt = Date.now() + 15000;
		return null;
	}
}

export async function getAlbums(signal: AbortSignal) {
	const result = await catalogRequest<Album[]>("/albums", signal);
	return result ?? (await axios.get<Album[]>(assetBase + "albums.json", { signal })).data;
}

let snapshot: Song[] | undefined;
export async function searchSongs(params: Query, signal: AbortSignal): Promise<TrackPage> {
	const result = await catalogRequest<TrackPage>("/songs/search", signal, params);
	if (result) return result;
	snapshot ??= (await axios.get<Song[]>(assetBase + "songs.json", { signal })).data;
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
	const hero = cover === (isPages ? "./art/1.png" : "/art/1.png") || (isPages && cover === location.origin + assetBase + "art/1.png");
	return hero ? assetBase + "art/sky.png" : cover;
}
