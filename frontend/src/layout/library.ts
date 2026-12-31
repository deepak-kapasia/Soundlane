import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useOutletContext } from "react-router-dom";
import type { Album, Song } from "@/types";
import { getAlbums } from "@/lib/catalog";
import { axiosInstance } from "@/lib/axios";
import { useAuthStore } from "@/stores/useAuthStore";

const guestKey = "soundlane.likes.v1";
export function useLibrary() {
	const userId = useAuthStore((s) => s.userId);
	const [liked, setLiked] = useState<Song[]>([]);
	const [ready, setReady] = useState(false);
	const [albums, setAlbums] = useState<Album[]>([]);
	const busy = useRef(new Set<string>());
	useEffect(() => {
		const controller = new AbortController();
		const { signal } = controller;
		getAlbums(signal)
			.then(setAlbums)
			.catch(() => {
				if (!signal.aborted) toast.error("Could not load albums");
			});
		async function load() {
			try {
				const saved = userId
					? (await axiosInstance.get("/library", { signal })).data
					: JSON.parse(localStorage.getItem(guestKey) || "[]");
				if (!signal.aborted && Array.isArray(saved))
					setLiked(saved.filter((s) => s?._id && s.title && s.audioUrl));
			} catch {
				if (!signal.aborted) toast.error("Could not load liked tracks");
			} finally {
				if (!signal.aborted) setReady(true);
			}
		}
		void load();
		return () => controller.abort();
	}, [userId]);
	const toggleLike = useCallback(
		async (song: Song) => {
			const id = song._id;
			if (!ready || busy.current.has(id)) return;
			busy.current.add(id);
			const remove = liked.some((item) => item._id === id);
			const update = (list: Song[]) => (remove ? list.filter((s) => s._id !== id) : [song, ...list]);
			try {
				if (userId) await axiosInstance.request({ url: "/library/" + id, method: remove ? "DELETE" : "PUT" });
				else localStorage.setItem(guestKey, JSON.stringify(update(liked)));
				setLiked(update);
			} catch {
				toast.error("Could not update liked tracks");
			} finally {
				busy.current.delete(id);
			}
		},
		[liked, ready, userId],
	);
	return { albums, liked, ready, toggleLike };
}
export const useCollection = () => useOutletContext<ReturnType<typeof useLibrary>>();
