import { axiosInstance } from "@/lib/axios";
import { socketOrigin } from "@/lib/config";
import type { Message, User } from "@/types";
import { create } from "zustand";
import { io, Socket } from "socket.io-client";
import toast from "react-hot-toast";
import { useAuthStore } from "./useAuthStore";

interface ChatStore {
	users: User[];
	profile: User | null;
	isLoading: boolean;
	connected: boolean;
	sharing: boolean;
	socket: Socket | null;
	onlineUsers: Set<string>;
	userActivities: Map<string, string>;
	messages: Message[];
	selectedUser: User | null;
	unread: Set<string>;
	fetchUsers: () => Promise<void>;
	initSocket: (token: () => Promise<string | null>) => void;
	disconnectSocket: () => void;
	sendMessage: (receiverId: string, content: string) => Promise<boolean>;
	fetchMessages: (userId: string) => Promise<void>;
	setSelectedUser: (user: User | null) => void;
}

const empty = () => ({
	users: [], profile: null, isLoading: false, connected: false, sharing: false, socket: null,
	onlineUsers: new Set<string>(), userActivities: new Map<string, string>(),
	messages: [], selectedUser: null, unread: new Set<string>(),
});

export const useChatStore = create<ChatStore>((set, get) => ({
	...empty(),
	setSelectedUser(selectedUser) {
		const unread = new Set(get().unread);
		if (selectedUser) unread.delete(selectedUser.clerkId);
		set({ selectedUser, unread, messages: [] });
		if (selectedUser) void get().fetchMessages(selectedUser.clerkId);
	},
	async fetchUsers() {
		const { socket } = get();
		set({ isLoading: true });
		try {
			const { data } = await axiosInstance.get<User[]>("/users");
			if (socket === get().socket) set({ users: data });
		} catch {
			if (socket === get().socket) toast.error("Could not load listeners");
		} finally {
			if (socket === get().socket) set({ isLoading: false });
		}
	},
	initSocket(getToken) {
		const socket = io(socketOrigin, {
			autoConnect: false, forceNew: true, transports: ["websocket"],
			auth: (done) => { void getToken().then((token) => done({ token })).catch(() => done({})); },
		});
		const append = (message: Message) => {
			const { selectedUser, messages } = get();
			if (!selectedUser || ![message.senderId, message.receiverId].includes(selectedUser.clerkId)) {
				if (message.receiverId === useAuthStore.getState().userId)
					set((s) => ({ unread: new Set(s.unread).add(message.senderId) }));
				return;
			}
			if (!messages.some((m) => m._id === message._id)) set({ messages: [...messages, message] });
		};
		socket.on("connect", () => {
			set({ connected: true });
			const peer = get().selectedUser;
			if (peer) void get().fetchMessages(peer.clerkId);
		});
		socket.on("listener_profile", (profile) => set({ profile }));
		socket.on("users_online", (ids) => set({ onlineUsers: new Set(ids) }));
		socket.on("activities", (items) => set({ userActivities: new Map(items) }));
		socket.on("user_connected", (id, profile) => {
			set((s) => ({
				onlineUsers: new Set(s.onlineUsers).add(id),
				users: profile && id !== useAuthStore.getState().userId && !s.users.some(u => u.clerkId === id)
					? [profile, ...s.users] : s.users,
			}));
		});
		socket.on("user_disconnected", (id) => {
			const onlineUsers = new Set(get().onlineUsers);
			const userActivities = new Map(get().userActivities);
			onlineUsers.delete(id);
			userActivities.delete(id);
			set({ onlineUsers, userActivities });
		});
		socket.on("activity_updated", ({ userId, activity }) =>
			set((s) => ({ userActivities: new Map(s.userActivities).set(userId, activity) })),
		);
		socket.on("receive_message", append);
		socket.on("message_sent", append);
		socket.on("disconnect", (reason) => {
			set({ connected: false, onlineUsers: new Set() });
			if (reason === "io server disconnect" && get().socket === socket) socket.connect();
		});
		socket.on("connect_error", () => {
			if (!socket.active) setTimeout(() => {
				if (get().socket === socket && !socket.connected) socket.connect();
			}, 5000);
		});
		set({ socket });
		socket.connect();
	},
	disconnectSocket() {
		get().socket?.removeAllListeners().disconnect();
		set(empty());
	},
	async sendMessage(receiverId, content) {
		const socket = get().socket;
		if (!socket?.connected) return false;
		try {
			const result = await socket.timeout(10000).emitWithAck("send_message", { receiverId, content });
			if (result.ok) return true;
			toast.error(result.error || "Message could not be sent");
		} catch {
			if (get().socket === socket) toast.error("Delivery unconfirmed. Check the conversation before retrying.");
		}
		return false;
	},
	async fetchMessages(id) {
		const { socket } = get();
		try {
			const { data } = await axiosInstance.get<Message[]>("/users/messages/" + encodeURIComponent(id));
			if (get().socket !== socket || get().selectedUser?.clerkId !== id) return;
			const all = new Map([...data, ...get().messages].map((m) => [m._id, m]));
			set({ messages: [...all.values()].sort((a,b) => a.createdAt.localeCompare(b.createdAt)) });
		} catch {
			if (get().socket === socket) toast.error("Could not load conversation");
		}
	},
}));
