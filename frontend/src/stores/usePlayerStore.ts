import { create } from "zustand";
import type { Song } from "@/types";

interface Player {
	queue: Song[];
	index: number;
	playing: boolean;
	repeat: boolean;
	start: (songs: Song[], index?: number, playing?: boolean) => void;
	toggle: () => void;
	move: (step: 1 | -1) => void;
	shuffle: () => void;
	playNext: (song: Song) => void;
}

export const usePlayerStore = create<Player>((set, get) => ({
	queue: [],
	index: 0,
	playing: false,
	repeat: false,
	start(queue, index = 0, playing = true) {
		if (queue[index]) set({ queue, index, playing });
	},
	toggle: () => set((s) => ({ playing: !!s.queue.length && !s.playing })),
	move(step) {
		const { queue, index, repeat } = get();
		if (!queue.length) return;
		const next = index + step;
		if (!queue[next] && !repeat) {
			if (step > 0) set({ playing: false });
			return;
		}
		set({ index: (next + queue.length) % queue.length, playing: true });
	},
	playNext(song) {
		const { queue, index } = get();
		const current = queue[index];
		if (current?._id === song._id) return;
		const updated = queue.filter((s) => s._id !== song._id);
		const at = current ? updated.indexOf(current) : 0;
		updated.splice(current ? at + 1 : 0, 0, song);
		set({ queue: updated, index: at });
	},
	shuffle() {
		const { index, queue } = get();
		if (queue.length < 2) return;
		const rest = queue.filter((_, i) => i !== index);
		for (let i = rest.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[rest[i], rest[j]] = [rest[j], rest[i]];
		}
		set({ queue: [queue[index], ...rest], index: 0 });
	},
}));
