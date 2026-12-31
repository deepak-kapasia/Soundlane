import { axiosInstance } from "@/lib/axios";
import { useAuthStore } from "@/stores/useAuthStore";
import { useChatStore } from "@/stores/useChatStore";
import { useAuth } from "@clerk/clerk-react";
import { useEffect, useState } from "react";

export default function AuthProvider({ children }: { children: React.ReactNode }) {
	const { isLoaded, getToken, userId } = useAuth();
	const [ready, setReady] = useState<string | null>();
	useEffect(() => {
		if (!isLoaded) return;
		const interceptor = axiosInstance.interceptors.request.use(async (config) => {
			const token = await getToken();
			if (token) config.headers.set("Authorization", "Bearer " + token);
			return config;
		});
		useAuthStore.setState({ userId: userId ?? null });
		if (userId) {
			void useAuthStore.getState().checkAdminStatus();
			useChatStore.getState().initSocket(getToken);
		}
		setReady(userId ?? null);
		return () => {
			axiosInstance.interceptors.request.eject(interceptor);
			useAuthStore.getState().reset();
			useChatStore.getState().disconnectSocket();
		};
	}, [getToken, userId, isLoaded]);
	if (!isLoaded || ready !== (userId ?? null)) return <div className="notice">Loading your library…</div>;
	return <div key={userId ?? "guest"}>{children}</div>;
}
