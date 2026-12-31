import { axiosInstance } from "@/lib/axios";
import { create } from "zustand";

interface AuthStore {
	userId: string | null;
	isAdmin: boolean;
	isLoading: boolean;
	checkAdminStatus: () => Promise<void>;
	reset: () => void;
}

export const useAuthStore = create<AuthStore>((set, get) => ({
	userId: null,
	isAdmin: false,
	isLoading: false,
	async checkAdminStatus() {
		const { userId } = get();
		set({ isLoading: true });
		const admin = await axiosInstance
			.get("/admin/check")
			.then((r) => r.data.admin === true)
			.catch(() => false);
		if (get().userId === userId) set({ isLoading: false, isAdmin: admin });
	},
	reset: () => set({ userId: null, isAdmin: false, isLoading: false }),
}));
