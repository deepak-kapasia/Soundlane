import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import { ensurePreviewCatalog } from "./seeds/preview.js";
import { fileURLToPath } from "node:url";
import cors from "cors";
import { createServer } from "node:http";
import { initializeSocket } from "./lib/socket.js";
import { connectDB } from "./lib/db.js";
import { sessionVerifier } from "./middleware/auth.middleware.js";
import userRoutes from "./routes/user.route.js";
import adminRoutes from "./routes/admin.route.js";
import authRoutes from "./routes/auth.route.js";
import songRoutes from "./routes/song.route.js";
import albumRoutes from "./routes/album.route.js";
import statRoutes from "./routes/stat.route.js";
import libraryRoutes, { Like } from "./routes/library.route.js";

const app = express();
const origin = process.env.CLIENT_URL || "http://localhost:3000";
const catalogOnly = process.env.CATALOG_ONLY === "true";
const previewApi = catalogOnly || process.env.PREVIEW_API === "true";
const server = createServer(app);
app.disable("x-powered-by");
app.use(cors({ origin }));
app.use(express.json({ limit: "32kb" }));
app.get("/api/health", async (_, res) => {
	res.set("Cache-Control", "no-store");
	try {
		await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 3000 });
		res.json({ status: "ok", mode: catalogOnly ? "catalog" : "connected", database: "mongodb" });
	} catch {
		res.status(503).json({ status: "unavailable" });
	}
});
if (previewApi) {
	app.get("/", (_, res) => res.json({
		service: "Soundlane API", health: "/api/health", albums: "/api/albums", tracks: "/api/songs/search",
	}));
}
if (!catalogOnly) {
	const verifySession = sessionVerifier({ origin, issuer: process.env.CLERK_ISSUER });
	app.locals.verifySession = verifySession;
	app.locals.io = initializeSocket(server, { verifySession, origin });
	app.use("/api/users", userRoutes);
	if (!previewApi) app.use("/api/admin", adminRoutes);
	app.use("/api/auth", authRoutes);
	if (!previewApi) app.use("/api/stats", statRoutes);
	app.use("/api/library", libraryRoutes);
}
app.use("/api/songs", songRoutes);
app.use("/api/albums", albumRoutes);
app.use("/api", (_, res) => res.status(404).json({ message: "Unknown endpoint" }));

if (!previewApi && process.env.NODE_ENV === "production") {
	const dist = new URL("../../frontend/dist/", import.meta.url);
	app.use(express.static(fileURLToPath(dist)));
	app.get("*", (_, res) => res.sendFile(fileURLToPath(new URL("index.html", dist))));
}

app.use((err, req, res, next) => {
	if (err.type === "entity.parse.failed") return res.sendStatus(400);
	if (err.type === "entity.too.large") return res.sendStatus(413);
	console.error("Request failed", err.name);
	res.status(500).json({ message: "Internal server error" });
});

await connectDB();
if (previewApi) {
	if (mongoose.connection.name !== "soundlane_demo") throw new Error("Use soundlane_demo for the preview catalog");
	await ensurePreviewCatalog(process.env.PREVIEW_BASE_URL);
}
if (!catalogOnly) await Like.init();
const port = Number(process.env.PORT || 5000);
server.listen(port, () => console.log("Server listening on port", port));
