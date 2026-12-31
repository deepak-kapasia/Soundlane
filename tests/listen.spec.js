const { test, expect } = require("@playwright/test");
const pages = process.env.TEST_PAGES === "1";
const live = !!process.env.TEST_LIVE_URL;
const api = process.env.VITE_CATALOG_URL || "https://soundlane-api.onrender.com/api";

// Local CI must stay deterministic even if Render is asleep. Live runs exercise the real API.
test.beforeEach(async ({ page }) => {
	if (pages && !live) await page.route(api + "/**", (route) => route.abort());
});

const button = (page, name) => page.getByRole("button", { name, exact: true });
const link = (page, name) => page.getByRole("link", { name, exact: true });
const tracks = (page) => page.locator("li.track");

test("search, album filters, pagination and empty states", async ({ page }) => {
	await page.goto("./");
	await expect(tracks(page)).toHaveCount(6);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
	await button(page, "Load more · 6 of 8").click();
	await expect(tracks(page)).toHaveCount(8);
	await link(page, "Quiet Hours").click();
	await expect(tracks(page)).toHaveCount(4);
	await button(page, "Sort by title").click();
	await expect(tracks(page).nth(1)).toContainText("Corner Table");
	const search = page.getByRole("textbox", { name: "Search tracks or artists" });
	await page.keyboard.press("/");
	await expect(search).toBeFocused();
	await search.fill("cedar");
	await expect(tracks(page)).toHaveCount(1);
	await expect(tracks(page)).toContainText(["Corner Table"]);
	await search.fill(".+");
	await expect(page.getByText("No matching tracks.")).toBeVisible();
	await page.getByRole("button", { name: "Clear search" }).first().click();
	await expect(tracks(page)).toHaveCount(4);
});
test("liked tracks survive reload and can be removed", async ({ page }) => {
	await page.goto("./");
	await button(page, "Like Daybreak").click();
	await expect(button(page, "Like Daybreak")).toHaveAttribute("aria-pressed", "true");
	await page.reload();
	await page.getByRole("link", { name: /Liked tracks/ }).click();
	await expect(tracks(page)).toHaveCount(1);
	await expect(tracks(page)).toContainText(["Daybreak"]);
	await button(page, "Like Daybreak").click();
	await expect(page.getByText(/Tap a heart/)).toBeVisible();
});
test("guest likes from the previous Pages address still load artwork and play", async ({ page }) => {
	test.skip(!pages, "Only the Pages deployment changed its base path");
	await page.addInitScript(() => {
		const oldBase = "https://deepak-kapasia.github.io/Spotify-clone/";
		localStorage.setItem("soundlane.likes.v1", JSON.stringify([{
			_id: "000000000000000000000003", title: "Daybreak", artist: "Mira Vale", duration: 14,
			imageUrl: oldBase + "art/3.png", audioUrl: oldBase + "previews/3.mp3",
		}]));
	});
	await page.goto("./");
	await page.getByRole("link", { name: /Liked tracks/ }).click();
	await expect(tracks(page).locator("img")).toHaveAttribute("src", "/Soundlane/art/3.png");
	await tracks(page).locator("button.trackName").click();
	await expect.poll(() => page.locator("audio").evaluate((el) => el.currentTime)).toBeGreaterThan(0);
	await expect(page.locator("audio")).toHaveAttribute("src", /\/Soundlane\/previews\/3\.mp3$/);
});
test("real audio plays, seeks, advances through a custom queue and pauses", async ({ page }) => {
	await page.goto("./");
	const audio = page.locator("audio");
	await button(page, "Play track").click();
	await expect.poll(() => audio.evaluate((el) => el.currentTime)).toBeGreaterThan(0);
	await button(page, "Play next Coastline").click();
	await expect(page.getByText("Up next · Coastline")).toBeVisible();
	await page.getByRole("slider", { name: "Seek" }).press("End");
	await expect(page.locator(".now")).toContainText("Coastline");
	await expect.poll(() => audio.evaluate((el) => !el.paused && el.currentTime > 0)).toBeTruthy();
	await button(page, "Pause").click();
	await expect.poll(() => audio.evaluate((el) => el.paused)).toBeTruthy();
	await button(page, "Repeat queue").click();
	await expect(button(page, "Repeat queue")).toHaveAttribute("aria-pressed", "true");
	await link(page, "Queue").click();
	await expect(tracks(page).nth(1)).toContainText("Coastline");
	await button(page, "Shuffle queue").click();
	await expect(tracks(page).first()).toContainText("Coastline");
	await expect(tracks(page)).toHaveCount(6);
});
test("a failed request can be retried and a delayed search cannot overwrite new results", async ({ page }) => {
	test.skip(pages, "Pages has a separate outage fallback");
	await page.route("**/api/songs/search?**", (r) => r.abort(), { times: 1 });
	await page.goto("./");
	await button(page, "Try again").click();
	await expect(tracks(page)).toHaveCount(6);
	const search = page.getByRole("textbox");
	let resume;
	const gate = new Promise((done) => {
		resume = done;
	});
	await page.route("**/api/songs/search?q=cedar&**", async (r) => {
		const response = await r.fetch();
		await gate;
		await r.fulfill({ response }).catch(() => {});
	});
	const pending = page.waitForRequest("**/api/songs/search?q=cedar&**");
	await search.fill("cedar");
	await pending;
	await search.fill("June");
	await expect(tracks(page)).toContainText(["Blue Hour", "Last Light"]);
	resume();
	await expect(tracks(page)).toContainText(["Blue Hour", "Last Light"]);
});

test("Pages can retry loading the catalog and restore an album from its URL", async ({ page }) => {
	test.skip(!pages, "Only the public player has a snapshot");
	await page.route(api + "/**", (route) => route.abort());
	await page.route("**/songs.json", (route) => route.abort(), { times: 1 });
	await page.goto("./");
	await button(page, "Try again").click();
	await expect(tracks(page)).toHaveCount(6);
	await expect.poll(() => page.locator(".track img").first().evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
	await link(page, "Quiet Hours").click();
	await expect(page).toHaveURL(/#\/albums\/\d+$/);
	await page.reload();
	await expect(tracks(page)).toHaveCount(4);
	await expect(tracks(page).first()).toContainText("Blue Hour");
});

test("Pages displays API results without relying on the static snapshot", async ({ page }) => {
	test.skip(!pages || (!live && !process.env.VITE_CATALOG_URL), "Requires a configured Pages endpoint");
	await page.route("**/songs.json", (route) => route.abort());
	await page.route("**/albums.json", (route) => route.abort());
	if (!live) {
		const songs = require("../.pages/songs.json");
		const albums = require("../.pages/albums.json");
		await page.route(api + "/albums", (route) => route.fulfill({ json: albums }));
		await page.route(api + "/songs/search?**", (route) => {
			const q = new URL(route.request().url()).searchParams.get("q");
			const items = songs.filter((item) => item.artist.toLowerCase().includes(q || "")).slice(0, 6);
			return route.fulfill({ json: { items, total: items.length, nextPage: null } });
		});
	}
	await page.goto("./");
	await expect(tracks(page)).toHaveCount(6);
	await expect(link(page, "Quiet Hours")).toBeVisible();
	const pending = page.waitForResponse(api + "/songs/search?q=cedar&**");
	await page.getByRole("textbox").fill("cedar");
	expect((await pending).status()).toBe(200);
	await expect(tracks(page)).toContainText(["Slow Motion", "Corner Table"]);
});
