import { Router } from "express";
import mongoose from "mongoose";
import { listenerRoom } from "../lib/socket.js";
import { Song } from "../models/song.model.js";
import { protectRoute } from "../middleware/auth.middleware.js";

const schema = new mongoose.Schema({
	owner: { type: String, required: true },
	song: { type: mongoose.Schema.Types.ObjectId, ref: "Song", required: true },
	addedAt: { type: Date, default: Date.now },
});
schema.index({ owner: 1, song: 1 }, { unique: true });
schema.index({ owner: 1, addedAt: -1, _id: -1 });
export const Like = mongoose.model("Like", schema);

const router = Router();
router.use(protectRoute);
router.get("/", async (req, res, next) => {
	try {
		const rows = await Like.find({ owner: req.auth.userId })
			.sort({ addedAt: -1, _id: -1 })
			.populate("song")
			.lean();
		res.json(rows.map((row) => row.song).filter(Boolean));
	} catch (err) {
		next(err);
	}
});
router.param("id", (req, res, next, id) => {
	if (!/^[a-f0-9]{24}$/.test(id)) return res.status(400).json({ message: "Invalid track" });
	next();
});
router.put("/:id", async (req, res, next) => {
	const entry = { owner: req.auth.userId, song: req.params.id };
	try {
		if (!(await Song.exists({ _id: entry.song }))) return res.sendStatus(404);
		const result = await Like.updateOne(entry, { $setOnInsert: entry }, { upsert: true });
		if (result.upsertedCount) req.app.locals.io?.to(listenerRoom(entry.owner)).emit("library_changed");
		res.sendStatus(204);
	} catch (err) {
		if (err.code === 11000) return res.sendStatus(204);
		next(err);
	}
});
router.delete("/:id", async (req, res, next) => {
	try {
		const result = await Like.deleteOne({ owner: req.auth.userId, song: req.params.id });
		if (result.deletedCount) req.app.locals.io?.to(listenerRoom(req.auth.userId)).emit("library_changed");
		res.sendStatus(204);
	} catch (err) {
		next(err);
	}
});
export default router;
