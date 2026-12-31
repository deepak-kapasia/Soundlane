import { randomBytes } from "node:crypto";
import { User } from "../models/user.model.js";

// Keep the directory independent of Clerk profile names, email addresses and photos.
export async function listenerProfile(clerkId) {
	return User.findOneAndUpdate({ clerkId }, {
		$setOnInsert: {
			clerkId,
			fullName: "Listener " + randomBytes(4).toString("hex").toUpperCase(),
			imageUrl: "/mark.svg",
		},
	}, { upsert: true, returnDocument: "after", timestamps: false })
		.select("clerkId fullName imageUrl").lean();
}

export async function authCallback(req, res, next) {
	try {
		res.json(await listenerProfile(req.auth.userId));
	} catch (error) {
		next(error);
	}
}
