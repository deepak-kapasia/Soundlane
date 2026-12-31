import "dotenv/config";
import express from "express";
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
const verifySession = sessionVerifier({ origin, issuer: process.env.CLERK_ISSUER });
app.locals.verifySession = verifySession;
const server = createServer(app);
initializeSocket(server, { verifySession, origin });
app.disable("x-powered-by");
app.use(cors({ origin }));
app.use(express.json({ limit: "32kb" }));
app.get("/api/health", (_, res) => res.json({ status: "ok", mode: "connected" }));
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/songs", songRoutes);
app.use("/api/albums", albumRoutes);
app.use("/api/stats", statRoutes);
app.use("/api/library", libraryRoutes);
app.use("/api", (_, res) => res.status(404).json({ message: "Unknown endpoint" }));

if (process.env.NODE_ENV === "production") {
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
await Like.init();
const port = Number(process.env.PORT || 5000);
server.listen(port, () => console.log("Server listening on port", port));
