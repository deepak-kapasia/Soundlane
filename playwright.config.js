const { defineConfig } = require("@playwright/test");
const pages = process.env.TEST_PAGES === "1";
const live = process.env.TEST_LIVE_URL;
const baseURL = live || (pages ? "http://127.0.0.1:4182/Spotify-clone/" : "http://127.0.0.1:4181/");
module.exports = defineConfig({
	testDir: "./tests",
	use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL, trace: "retain-on-failure" },
	projects: [
		{ name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
		{ name: "phone", use: { viewport: { width: 375, height: 812 }, hasTouch: true } },
	],
	webServer: live ? undefined : pages ? {
		command: "npm run preview --prefix frontend -- --mode pages --host 127.0.0.1 --port 4182 --strictPort",
		url: baseURL,
	} : {
		command: "node backend/src/demo.js",
		env: { PORT: "4181" },
		url: "http://127.0.0.1:4181/api/health",
	},
});
