const { defineConfig } = require("@playwright/test");
module.exports = defineConfig({
	testDir: "./tests",
	use: { baseURL: "http://127.0.0.1:4181", channel: process.env.PLAYWRIGHT_CHANNEL, trace: "retain-on-failure" },
	projects: [
		{ name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
		{ name: "phone", use: { viewport: { width: 375, height: 812 }, hasTouch: true } },
	],
	webServer: {
		command: "node backend/src/demo.js",
		env: { PORT: "4181" },
		url: "http://127.0.0.1:4181/api/health",
	},
});
