import { Server } from "socket.io";
import { Message } from "../models/message.model.js";
import { User } from "../models/user.model.js";
import { listenerProfile } from "../controller/auth.controller.js";

export const listenerRoom = (id) => "listener:" + id;

export function initializeSocket(server, { verifySession, origin }) {
	const io = new Server(server, { cors: { origin }, maxHttpBufferSize: 16384 });
	const activities = new Map();
	io.use(async (socket, next) => {
		try {
			const auth = await verifySession(socket.handshake.auth.token, socket.handshake.headers.origin);
			const profile = await listenerProfile(auth.userId);
			socket.data = { ...auth, profile };
			next();
		} catch {
			next(new Error("Sign in required"));
		}
	});
	io.on("connection", (socket) => {
		const { userId, expires, profile } = socket.data;
		const timer = setTimeout(() => socket.disconnect(true), Math.max(0, expires - Date.now()));
		socket.join(listenerRoom(userId));
		if (!activities.has(userId)) {
			activities.set(userId, "Idle");
			io.emit("user_connected", userId, profile);
		}
		socket.emit("listener_profile", profile);
		socket.emit("users_online", [...activities.keys()]);
		socket.emit("activities", [...activities]);
		socket.on("update_activity", (data) => {
			const activity = data?.activity;
			if (typeof activity !== "string" || activity.length > 200 || !activity.trim()) return;
			activities.set(userId, activity);
			io.emit("activity_updated", { userId, activity });
		});
		let lastSent = 0;
		socket.on("send_message", async (data, ack) => {
			const fail = (error) => typeof ack === "function" ? ack({ error }) : socket.emit("message_error", error);
			const receiverId = data?.receiverId;
			const content = typeof data?.content === "string" ? data.content.trim() : "";
			if (typeof receiverId !== "string" || receiverId === userId || !receiverId ||
				receiverId.length > 128 || !content || content.length > 2000 || Date.now() >= expires)
				return fail("Invalid message");
			if (Date.now() - lastSent < 250) return fail("Please wait a moment");
			lastSent = Date.now();
			try {
				if (!(await User.exists({ clerkId: receiverId }))) return fail("Unknown recipient");
				const message = await Message.create({ senderId: userId, receiverId, content });
				io.to(listenerRoom(receiverId)).emit("receive_message", message);
				io.to(listenerRoom(userId)).emit("message_sent", message);
				if (typeof ack === "function") ack({ ok: true });
			} catch {
				fail("Could not save message");
			}
		});
		socket.on("disconnect", () => {
			clearTimeout(timer);
			if (io.sockets.adapter.rooms.has(listenerRoom(userId))) return;
			activities.delete(userId);
			io.emit("user_disconnected", userId);
		});
	});
	return io;
}
