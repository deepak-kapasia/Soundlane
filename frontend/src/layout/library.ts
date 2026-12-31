import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useOutletContext } from "react-router-dom";
import type { Album, Song } from "@/types";
import { getAlbums } from "@/lib/catalog";
import { axiosInstance } from "@/lib/axios";
import { useAuthStore } from "@/stores/useAuthStore";
import { useChatStore } from "@/stores/useChatStore";

const guestKey = "soundlane.likes.v1";
function guestLikes(): Song[] {
	try {
		const saved = JSON.parse(localStorage.getItem(guestKey) || "[]");
		return Array.isArray(saved) ? saved.filter(s => /^[0-9a-f]{24}$/i.test(s?._id) && s.title && s.audioUrl) : [];
	} catch { return []; }
}

export function useLibrary() {
	const userId = useAuthStore((s) => s.userId);
	const socket = useChatStore((s) => s.socket);
	const [liked, setLiked] = useState<Song[]>(() => userId ? [] : guestLikes());
	const [ready, setReady] = useState(!userId);
	const [failed, setFailed] = useState(false);
	const [albums, setAlbums] = useState<Album[]>([]);
	const [local, setLocal] = useState(() => userId ? guestLikes() : []);
	const [importing, setImporting] = useState(false);
	const busy = useRef(new Set<string>());
	const generation = useRef(0);
	const invalidate = useCallback(() => { generation.current++; }, []);
	const refresh = useCallback(async () => {
		if (!userId) return;
		const version = ++generation.current;
		try {
			const { data } = await axiosInstance.get<Song[]>("/library");
			if (generation.current === version) {
				setLiked(data);
				setReady(true);
				setFailed(false);
			}
		} catch {
			if (generation.current === version) setFailed(true);
		}
	}, [userId]);
	useEffect(() => {
		const controller = new AbortController();
		const { signal } = controller;
		getAlbums(signal).then(setAlbums).catch(() => {
			if (!signal.aborted) toast.error("Could not load albums");
		});
		return () => controller.abort();
	}, []);
	useEffect(() => {
		if (!userId) return;
		void refresh();
		socket?.on("library_changed", refresh);
		socket?.on("connect", refresh);
		window.addEventListener("focus", refresh);
		return () => {
			invalidate();
			socket?.off("library_changed", refresh);
			socket?.off("connect", refresh);
			window.removeEventListener("focus", refresh);
		};
	}, [userId, refresh, socket, invalidate]);
	const toggleLike = useCallback(async (song: Song) => {
		const id = song._id;
		if (!ready) { toast("Your library is still connecting"); void refresh(); return; }
		if (busy.current.has(id)) return;
		busy.current.add(id);
		const remove = liked.some((item) => item._id === id);
		const update = (list: Song[]) => {
			const rest = list.filter((item) => item._id !== id);
			return remove ? rest : [song, ...rest];
		};
		try {
			if (userId) {
				await axiosInstance.request({ url: "/library/" + id, method: remove ? "DELETE" : "PUT" });
				void refresh();
			} else localStorage.setItem(guestKey, JSON.stringify(update(liked)));
			setLiked(update);
		} catch { toast.error("Could not update liked tracks"); }
		finally { busy.current.delete(id); }
	}, [liked, ready, userId, refresh]);
	const saveGuestLikes = async () => {
		if (!userId || !ready || importing) return;
		setImporting(true);
		try {
			await Promise.all(local.map(s => axiosInstance.put("/library/" + s._id)));
			localStorage.removeItem(guestKey);
			setLocal([]);
			toast.success("Device likes saved to your account");
		} catch { toast.error("Could not finish syncing. Your device likes are still here."); }
		finally { await refresh(); setImporting(false); }
	};
	return { albums, liked, ready, failed, refresh, toggleLike, localCount: local.length, importing, saveGuestLikes };
}
export const useCollection = () => useOutletContext<ReturnType<typeof useLibrary>>();
