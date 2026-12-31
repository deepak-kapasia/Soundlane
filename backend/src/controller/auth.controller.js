import { clerkClient } from "@clerk/express";
import { User } from "../models/user.model.js";

export const authCallback = async (req, res, next) => {
	try {
		const clerkId = req.auth.userId;
		const { firstName, lastName, imageUrl, username } = await clerkClient.users.getUser(clerkId);
		const fullName = [firstName, lastName].filter(Boolean).join(" ") || username || "Listener";
		await User.updateOne({ clerkId }, { $set: { fullName, imageUrl } }, { upsert: true });
		res.json({ success: true });
	} catch (error) {
		next(error);
	}
};
