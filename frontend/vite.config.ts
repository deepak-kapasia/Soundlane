import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
	plugins: [react()],
	base: mode === "pages" ? "/Spotify-clone/" : "/",
	// The Pages exporter copies just the artwork and audio in the guest catalog.
	build: mode === "pages" ? { copyPublicDir: false, outDir: "../.pages", emptyOutDir: true } : {},
	resolve: {
		alias: {
			"@": path.resolve(__dirname, "./src"),
		},
	},
	server: {
		port: 3000,
		proxy: { "/api": "http://localhost:5000", "/socket.io": { target: "http://localhost:5000", ws: true } },
	},
}));
