import { axiosInstance } from "@/lib/axios";
import type { Message, User } from "@/types";
import { create } from "zustand";
import { io, Socket } from "socket.io-client";
import toast from "react-hot-toast";

interface ChatStore {
	users: User[];
	isLoading: boolean;
	socket: Socket | null;
	onlineUsers: Set<string>;
	userActivities: Map<string, string>;
	messages: Message[];
	selectedUser: User | null;
	fetchUsers: () => Promise<void>;
	initSocket: (token: () => Promise<string | null>) => void;
	disconnectSocket: () => void;
	sendMessage: (receiverId: string, content: string) => void;
	fetchMessages: (userId: string) => Promise<void>;
	setSelectedUser: (user: User | null) => void;
}

const empty = () => ({
	users: [],
	isLoading: false,
	socket: null,
	onlineUsers: new Set<string>(),
	userActivities: new Map<string, string>(),
	messages: [],
	selectedUser: null,
});

export const useChatStore = create<ChatStore>((set, get) => ({
	...empty(),
	setSelectedUser: (selectedUser) => set({ selectedUser, messages: [] }),
	async fetchUsers() {
		const { socket } = get();
		set({ isLoading: true });
		try {
			const { data } = await axiosInstance.get<User[]>("/users");
			if (socket === get().socket) set({ users: data });
		} catch {
			toast.error("Could not load listeners");
		} finally {
			if (socket === get().socket) set({ isLoading: false });
		}
	},
	initSocket(getToken) {
		const socket = io({
			autoConnect: false,
			forceNew: true,
			auth: (done) => {
				void getToken()
					.then((token) => done({ token }))
					.catch(() => done({}));
			},
		});
		const append = (message: Message) => {
			const { selectedUser, messages } = get();
			if (!selectedUser || ![message.senderId, message.receiverId].includes(selectedUser.clerkId)) return;
			if (!messages.some((m) => m._id === message._id)) set({ messages: [...messages, message] });
		};
		socket.on("users_online", (ids) => set({ onlineUsers: new Set(ids) }));
		socket.on("activities", (items) => set({ userActivities: new Map(items) }));
		socket.on("user_connected", (id) => set((s) => ({ onlineUsers: new Set(s.onlineUsers).add(id) })));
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
		socket.on("message_error", () => toast.error("Message could not be sent"));
		socket.on("disconnect", (reason) => {
			if (reason === "io server disconnect" && get().socket === socket) socket.connect();
		});
		set({ socket });
		socket.connect();
	},
	disconnectSocket() {
		get().socket?.removeAllListeners().disconnect();
		set(empty());
	},
	sendMessage(receiverId, content) {
		const socket = get().socket;
		if (!socket?.connected) {
			toast.error("Chat is offline");
			return;
		}
		socket.emit("send_message", { receiverId, content });
	},
	async fetchMessages(id) {
		const { socket } = get();
		try {
			const { data } = await axiosInstance.get<Message[]>("/users/messages/" + encodeURIComponent(id));
			if (get().socket !== socket || get().selectedUser?.clerkId !== id) return;
			const all = new Map([...data, ...get().messages].map((m) => [m._id, m]));
			set({ messages: [...all.values()] });
		} catch {
			toast.error("Could not load conversation");
		}
	},
}));
