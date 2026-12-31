# Soundlane

[**Open the live player**](https://deepak-kapasia.github.io/Spotify-clone/) · No account required.

A music discovery app for web, Android and iOS. Search by track or artist, save a favorite, and put another track next in the queue. The included guest preview plays eight original instrumental clips without cloud credentials.

[![Soundlane checks](https://github.com/deepak-kapasia/Spotify-clone/actions/workflows/checks.yml/badge.svg)](https://github.com/deepak-kapasia/Spotify-clone/actions/workflows/checks.yml)

![Soundlane web player with search, album filters, an illustrated sunset and a playback queue](docs/player.png)

## Public demo

GitHub Pages serves the React player, artwork and audio. The [Express API on Render](https://soundlane-api.onrender.com/) reads the catalog from MongoDB Atlas. Try the [database health check](https://soundlane-api.onrender.com/api/health), [albums](https://soundlane-api.onrender.com/api/albums) or [artist search](https://soundlane-api.onrender.com/api/songs/search?q=cedar).

If the API is unreachable or takes longer than two seconds, the player uses the exported SQLite catalog. After a connection failure it tries Render again on a new request after 15 seconds. Guest likes stay on the device. Account data and messages always use authenticated endpoints.

## Accounts and chat

The public preview uses a separate Clerk development instance with Google and email sign-in. It is intended for testing. Use **Sign in** to connect a personal library, or keep listening as a guest.

1. Sign in on two devices with the same account. Tap a heart on either device. Both libraries refresh using a private Socket.IO room. In the web player, **Liked tracks** also offers to move any guest likes on this browser to your account.
2. To try chat, use two different accounts. Each account receives a listener alias. Open **Chat**, find the other listener by alias and send a direct message. Online status is visible to signed-in listeners. The web player only shares your current track when you enable that option under **Friends**.
3. Reload the chat and reopen the conversation. The server retrieves the latest 100 messages between those two users. Messages are stored in MongoDB and are not end-to-end encrypted.

The API verifies Clerk session signatures using the issuer's public signing keys. The preview directory uses generated aliases and does not copy email addresses, names or account photos. The public deployment leaves admin uploads disabled.

Each successful check on `main` publishes the tested build. Run `npm run build:pages` after setup to create it locally. Run `npm run preview --prefix frontend -- --mode pages` and open the printed URL ending in `/Spotify-clone/`.

## Render deployment

The service runs the [backend-only release](https://github.com/deepak-kapasia/Spotify-clone/tree/render-api) with Node 22, `npm ci --omit=dev --no-audit` and `npm start`. The health check at `/api/health` pings MongoDB. To release a tested backend commit, run `sh scripts/publish-api.sh` from that commit. The script pushes only the runtime source and package manifests to `render-api`. Render deploys that branch automatically.

- Set `CATALOG_ONLY=false`, `PREVIEW_API=true`, `CLERK_ISSUER` to the Clerk Frontend API origin, `NODE_ENV=production`, `CLIENT_URL=https://deepak-kapasia.github.io` and `PREVIEW_BASE_URL=https://deepak-kapasia.github.io/Spotify-clone/` on Render.
- Store `MONGODB_URI` only in the server environment. Use a database user scoped to `soundlane_demo` and limit the Atlas access list to the service's outbound ranges. Catalog startup inserts missing previews by stable ID and preserves existing records.
- The Pages build uses the public `VITE_CLERK_PUBLISHABLE_KEY`. The workflow sets `VITE_CATALOG_URL` to `https://soundlane-api.onrender.com/api`. Local Pages builds without that variable use just the bundled catalog.

## Try it locally

Use Node.js 22.13 or newer on the 22, 24 or 26 release line. From the repository root, run

```sh
npm run setup
npm run demo
```

Open [the local player](http://127.0.0.1:4176). The Express server serves the compiled React app, a read-only SQLite catalog and the preview audio. The database is created in memory at startup. Guest likes stay in this browser.

1. Press **/** and search for **Cedar**. Try the **Quiet Hours** album filter or sort by title.
2. Click a heart. Open **Liked tracks**, reload the page, and check that your selection is still there.
3. Play **Afterglow**. Press **+** on **Coastline**, then use the seek bar to jump to the end. The player advances to **Coastline**.
4. Open **Queue** to inspect the new order. Shuffle keeps the current track playing. Repeat wraps at the end of the queue.

[See the phone-sized web layout](docs/phone-web.png)

## React Native with Expo

The [native client](mobile/App.tsx) uses a virtualized FlatList, Expo Audio and device-local AsyncStorage. It shares the REST catalog with the browser and supports search, pagination, likes, and previous, next and automatic track changes. Clerk hosted authentication and Expo SecureStore handle native sessions. Signed-in users share their likes and direct messages with the web player. Use `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` to pair a custom backend with your own Clerk app.

Run `npm start --prefix mobile` to use the hosted API. To use your local catalog instead, connect both devices to a trusted Wi-Fi network. Start the **guest** server on your computer with `HOST=0.0.0.0 npm run demo`. In a second terminal, replace the example address below with the computer's LAN address or an HTTPS preview server. Use an Expo SDK 58 compatible client.

```sh
EXPO_PUBLIC_SERVER_URL=http://192.168.1.10:4176 npm start --prefix mobile
```

For local testing the iOS simulator can use `http://localhost:4176`. The Android emulator can use `http://10.0.2.2:4176`. If the device blocks plain HTTP, use HTTPS.

## Local web mode with an independent database

This mode needs a dedicated MongoDB database and a Clerk application. Copy [backend/.env.sample](backend/.env.sample) to `backend/.env` and [frontend/.env.sample](frontend/.env.sample) to `frontend/.env`. Configure the matching web origin in Clerk. The example server uses a dedicated database without the preview seed.

- Set `CLIENT_URL` to the exact web origin and `CLERK_ISSUER` to the issuer of the application's Clerk session tokens. Only the publishable key belongs in the web build. Server-side Clerk credentials are needed only for the optional admin checks.
- Set `MONGODB_URI` to the dedicated database. Connected mode reads its own songs and albums. The preview leaves that database untouched.
- To upload tracks, configure Cloudinary and set `ADMIN_EMAIL` to the verified primary email of the admin. Use audio and artwork you have permission to publish.

Run `npm run dev --prefix backend` and `npm run dev --prefix frontend` in separate terminals. Open [the development site](http://localhost:3000). Vite proxies API and Socket.IO requests to port 5000. For a single server build, run `npm run build` followed by `NODE_ENV=production npm start` with the correct public origin.

## Design and trade-offs

| Area | Implementation |
| --- | --- |
| [Discovery](frontend/src/pages/home/HomePage.tsx) | Search waits 280 ms after typing. AbortController cancels obsolete requests. Stable IDs, memoized rows and separate playback timing keep track lists independent of seek updates. |
| [Catalog API](backend/src/catalog.js) | `GET /api/songs/search` accepts `q`, `album`, `sort`, `page` and `limit`. The response includes `items`, `total` and `nextPage`. Results use an ID tie-breaker. Pages contain at most 40 tracks. |
| [SQLite](backend/src/demo.js) | A transaction seeds eight short previews. Bound parameters keep input separate from the statement. Indexes cover the album and sort fields. |
| [MongoDB](backend/src/models/song.model.js) | The connected catalog uses compound indexes for recent and album views. Literal substring search can scan the catalog. A larger collection would benefit from a dedicated search index. |
| [Library](backend/src/routes/library.route.js) | Signed-in listeners can list likes and use PUT or DELETE on `/api/library/:id`. An upsert and a unique owner/track index prevent duplicate likes across retries. |
| [Sessions](backend/src/middleware/auth.middleware.js) | The server checks the JWT signature, issuer, expiry, session and authorized origin. The browser requests a current Clerk token for each API call and socket handshake. |
| [Chat](backend/src/lib/socket.js) | Each verified listener has a private Socket.IO room. The server assigns the sender ID, validates the recipient and saves messages. Presence lasts until the last tab leaves. Sockets renew their Clerk session on reconnect and refresh the active conversation. Presence state is local to one server process. |

## Tests and container

- `npm run check` runs API tests, web lint, the production web build and native type checking. The MongoDB tests start a disposable instance using a local binary or a download managed by mongodb-memory-server.
- `npx playwright install chromium --only-shell` and `npm run test:web` run browser tests at desktop and phone sizes. These tests use the guest server, including actual media playback.
- `npm run export --prefix mobile` creates Android and iOS JavaScript bundles. Device testing is a separate step.
- `docker build -t soundlane .` and `docker run --rm -p 4176:4176 soundlane` run the guest preview as a non-root user. Check `/api/health` for readiness.
- [GitHub Actions](.github/workflows/checks.yml) runs the checks and verifies the Docker image on pushes, pull requests and manual runs.

The preview uses original Sound-generated instrumentals, split into short clips with fades, and custom landscape artwork. Track and artist names in the preview are fictional.
