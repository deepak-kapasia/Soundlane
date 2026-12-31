import { Song } from "./models/song.model.js";

export function parseSearch({ q = "", album, page = "1", limit = "12", sort = "newest" }) {
	const positive = (value, max) =>
		typeof value === "string" && /^[1-9]\d{0,3}$/.test(value) && Number(value) <= max;
	if (
		typeof q !== "string" ||
		q.length > 80 ||
		/[\u0000-\u001f]/.test(q) ||
		(album !== undefined && (typeof album !== "string" || !/^[0-9a-f]{24}$/.test(album))) ||
		!positive(page, 1000) ||
		!positive(limit, 40) ||
		!["newest", "title"].includes(sort)
	) {
		return null;
	}
	return { q: q.trim(), album, page: Number(page), limit: Number(limit), sort };
}

export function searchRoute(search) {
	return async (req, res, next) => {
		const params = parseSearch(req.query);
		if (!params) return res.status(400).json({ message: "Invalid search parameters" });
		try {
			const { items, total } = await search(params);
			const { page, limit } = params;
			res.json({ items, total, page, nextPage: page * limit < total && page < 1000 ? page + 1 : null });
		} catch (error) {
			next(error);
		}
	};
}

export async function mongoSearch({ q, album, page, limit, sort }) {
	const filter = {};
	if (album) filter.albumId = album;
	if (q) {
		const literal = new RegExp(q.replace(/[.*+?^${}|[\]\\]/g, "\\$&"), "i");
		filter.$or = [{ title: literal }, { artist: literal }];
	}
	const order = sort === "title" ? { title: 1, _id: 1 } : { createdAt: -1, _id: -1 };
	const [items, total] = await Promise.all([
		Song.find(filter)
			.sort(order)
			.skip((page - 1) * limit)
			.limit(limit)
			.lean(),
		Song.countDocuments(filter),
	]);
	return { items, total };
}
