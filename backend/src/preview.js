const tracks = [
	["Afterglow", "Mira Vale", 15],
	["Slow Motion", "Cedar Club", 14],
	["Daybreak", "Mira Vale", 14],
	["Coastline", "North Window", 15],
	["Blue Hour", "June Atlas", 11],
	["Corner Table", "Cedar Club", 15],
	["In Rotation", "Nova Lane", 14],
	["Last Light", "June Atlas", 14],
];

const key = (n) => String(n).padStart(24, "0");

// Stable IDs let the SQLite demo, browser favorites and MongoDB share one catalog.
export function previewCatalog(base = "/") {
	const albums = ["City Lights", "Quiet Hours"].map((title, i) => ({
		_id: key(101 + i),
		title,
		artist: "Various artists",
		releaseYear: 2026,
		imageUrl: base + "art/" + (1 + 4 * i) + ".png",
	}));
	const songs = tracks.map(([title, artist, duration], i) => {
		const time = new Date(Date.UTC(2026, 4, 20 - i)).toISOString();
		return {
			_id: key(i + 1), title, artist,
			albumId: albums[Math.floor(i / 4)]._id,
			duration,
			imageUrl: base + "art/" + (i + 1) + ".png",
			audioUrl: base + "previews/" + (i + 1) + ".mp3",
			createdAt: time, updatedAt: time,
		};
	});
	return { songs, albums };
}
