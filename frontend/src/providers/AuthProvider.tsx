import { axiosInstance } from "@/lib/axios";
import { isPages, socketOrigin } from "@/lib/config";
import { useAuthStore } from "@/stores/useAuthStore";
import { useChatStore } from "@/stores/useChatStore";
import { usePlayerStore } from "@/stores/usePlayerStore";
import { useAuth } from "@clerk/clerk-react";
import { useEffect, useRef, useState } from "react";

export default function AuthProvider({ children }: { children: React.ReactNode }) {
	const { isLoaded, getToken, userId } = useAuth();
	const [account, setAccount] = useState<string | null>(null);
	const current = useRef(getToken);
	current.current = getToken;
	useEffect(() => {
		if (!isLoaded || !userId) return;
		let active = true;
		const interceptor = axiosInstance.interceptors.request.use(async (config) => {
			const target = new URL(axiosInstance.getUri(config), location.origin);
			if (target.origin !== socketOrigin || !target.pathname.startsWith("/api/"))
				throw new Error("Unexpected service");
			if (target.pathname === "/api/albums" || target.pathname === "/api/songs/search") return config;
			const token = await current.current();
			if (!active || !token) throw new Error("Session expired");
			config.headers.set("Authorization", "Bearer " + token);
			return config;
		});
		useAuthStore.setState({ userId });
		if (!isPages) void useAuthStore.getState().checkAdminStatus();
		useChatStore.getState().initSocket(() => current.current({ skipCache: true }));
		setAccount(userId);
		return () => {
			active = false;
			axiosInstance.interceptors.request.eject(interceptor);
			useChatStore.getState().disconnectSocket();
			useAuthStore.getState().reset();
			usePlayerStore.setState({ queue: [], index: 0, playing: false });
			setAccount(null);
		};
	}, [userId, isLoaded]);
	if (account !== (userId ?? null)) return <div className="notice">Opening your library…</div>;
	return <div key={account ?? "guest"}>{children}</div>;
}
