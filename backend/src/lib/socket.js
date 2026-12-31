import { Server } from "socket.io";
import { Message } from "../models/message.model.js";
import { User } from "../models/user.model.js";

export function initializeSocket(server, { verifySession, origin }) {
	const io = new Server(server, { cors: { origin }, maxHttpBufferSize: 16384 });
	const activities = new Map();
	const room = (id) => "listener:" + id;
	io.use(async (socket, next) => {
		try {
			socket.data = await verifySession(socket.handshake.auth.token);
			next();
		} catch {
			next(new Error("Sign in required"));
		}
	});
	io.on("connection", (socket) => {
		const { userId, expires } = socket.data;
		// Require another signed handshake on expiry, including for passive listeners.
		const timer = setTimeout(() => socket.disconnect(true), Math.max(0, expires - Date.now()));
		socket.join(room(userId));
		if (!activities.has(userId)) {
			activities.set(userId, "Idle");
			io.emit("user_connected", userId);
		}
		socket.emit("users_online", [...activities.keys()]);
		socket.emit("activities", [...activities]);
		socket.on("update_activity", (data) => {
			const activity = data?.activity;
			if (typeof activity !== "string" || activity.length > 200 || !activity.trim()) return;
			activities.set(userId, activity);
			io.emit("activity_updated", { userId, activity });
		});
		socket.on("send_message", async (data) => {
			const receiverId = data?.receiverId;
			const content = typeof data?.content === "string" ? data.content.trim() : "";
			if (
				typeof receiverId !== "string" ||
				receiverId === userId ||
				!receiverId ||
				receiverId.length > 128 ||
				!content ||
				content.length > 2000
			)
				return socket.emit("message_error", "Invalid message");
			try {
				if (!(await User.exists({ clerkId: receiverId })))
					return socket.emit("message_error", "Unknown recipient");
				const message = await Message.create({ senderId: userId, receiverId, content });
				io.to(room(receiverId)).emit("receive_message", message);
				io.to(room(userId)).emit("message_sent", message);
			} catch {
				socket.emit("message_error", "Could not save message");
			}
		});
		socket.on("disconnect", () => {
			clearTimeout(timer);
			if (io.sockets.adapter.rooms.has(room(userId))) return;
			activities.delete(userId);
			io.emit("user_disconnected", userId);
		});
	});
	return io;
}
