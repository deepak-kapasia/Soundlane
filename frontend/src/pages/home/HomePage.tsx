import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownAZ, AudioLines, CirclePlus, Heart, ListEnd, Pause, Play, Search, X } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import Topbar from "@/components/Topbar";
import { useCollection } from "@/layout/library";
import { searchSongs, spotlightArt, type TrackPage } from "@/lib/catalog";
import { formatTime } from "@/lib/time";
import { usePlayerStore } from "@/stores/usePlayerStore";
import type { Song } from "@/types";

type Props = { view?: "discover" | "queue" | "liked" };

const Track = memo(function Track({
	song,
	index,
	liked,
	current,
	playing,
	play,
	like,
	queue,
}: {
	song: Song;
	index: number;
	liked: boolean;
	current: boolean;
	playing: boolean;
	play: (index: number) => void;
	like: (s: Song) => void;
	queue: boolean;
}) {
	const next = usePlayerStore((s) => s.playNext);
	return (
		<li className={"track" + (current ? " selected" : "")}>
			<button
				className="trackName"
				aria-label={(playing ? "Pause " : "Play ") + song.title}
				onClick={() => play(index)}
			>
				<span className="trackNumber">
					{playing ? <AudioLines size={16} /> : String(index + 1).padStart(2, "0")}
				</span>
				<img alt="" src={song.imageUrl} loading="lazy" width="46" height="46" />
				<span>
					<b>{song.title}</b>
					<small>{song.artist}</small>
				</span>
			</button>
			<time>{formatTime(song.duration)}</time>
			<button
				aria-label={"Like " + song.title}
				title="Liked tracks"
				aria-pressed={liked}
				onClick={() => like(song)}
			>
				<Heart fill={liked ? "currentColor" : "none"} />
			</button>
			{!queue && (
				<button
					aria-label={"Play next " + song.title}
					title="Play next"
					disabled={current}
					onClick={() => {
						next(song);
						toast.success("Up next · " + song.title);
					}}
				>
					<CirclePlus />
				</button>
			)}
		</li>
	);
});

function UpNext() {
	const { queue, index, start } = usePlayerStore();
	return (
		<aside className="next">
			<h2>
				Up next{" "}
				<Link to="/queue" aria-label="View queue">
					<ListEnd size={20} />
				</Link>
			</h2>
			{queue[index + 1] && (
				<img className="sleeve" alt={queue[index + 1].title + " cover"} src={queue[index + 1].imageUrl} />
			)}
			{queue.slice(index + 1, index + 5).map((song, i) => (
				<button className="trackName" key={song._id} onClick={() => start(queue, index + i + 1)}>
					<img alt="" src={song.imageUrl} />
					<span>
						<b>{song.title}</b>
						<small>{song.artist}</small>
					</span>
				</button>
			))}
			{index >= queue.length - 1 && <p className="notice">Add tracks with the + button.</p>}
		</aside>
	);
}

export default function HomePage({ view = "discover" }: Props) {
	const { albumId } = useParams();
	const { albums, liked, toggleLike, ready, failed: syncFailed, refresh, importing, localCount, saveGuestLikes } = useCollection();
	const album = albums.find((a) => a._id === albumId);
	const { queue, index, playing, start, toggle } = usePlayerStore();
	const [q, setQ] = useState("");
	const [sort, setSort] = useState<"newest" | "title">("newest");
	const [page, setPage] = useState(1);
	const [retry, setRetry] = useState(0);
	const [result, setResult] = useState<TrackPage>({ items: [], total: 0, nextPage: null });
	const [loading, setLoading] = useState(view === "discover");
	const [failed, setFailed] = useState(false);
	const input = useRef<HTMLInputElement>(null);
	const isCatalog = view === "discover";
	const likedIds = useMemo(() => new Set(liked.map((s) => s._id)), [liked]);
	const term = q.trim();
	useEffect(() => {
		if (!isCatalog) return;
		const controller = new AbortController();
		const { signal } = controller;
		setLoading(true);
		setFailed(false);
		const timer = setTimeout(
			async () => {
				try {
					const data = await searchSongs({ q: term, album: albumId, page, limit: 6, sort }, signal);
					if (signal.aborted) return;
					setResult((old) => ({ ...data, items: page === 1 ? data.items : [...old.items, ...data.items] }));
					if (!usePlayerStore.getState().queue.length && page === 1) start(data.items, 0, false);
				} catch {
					if (!signal.aborted) setFailed(true);
				} finally {
					if (!signal.aborted) setLoading(false);
				}
			},
			term && page === 1 ? 280 : 0,
		);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	}, [isCatalog, term, albumId, page, sort, retry, start]);
	useEffect(() => {
		const key = (e: KeyboardEvent) => {
			if (e.key === "/" && document.activeElement !== input.current && !e.metaKey && !e.ctrlKey) {
				e.preventDefault();
				input.current?.focus();
			}
		};
		window.addEventListener("keydown", key);
		return () => window.removeEventListener("keydown", key);
	}, []);
	const tracks = useMemo(() => {
		if (isCatalog) return result.items;
		const list = view === "liked" ? liked : queue;
		const search = term.toLowerCase();
		return list.filter((s) => (s.title + " " + s.artist).toLowerCase().includes(search));
	}, [result.items, isCatalog, view, queue, liked, term]);
	const current = queue[index];
	const play = useCallback(
		(at: number) => {
			const song = tracks[at];
			if (!song) return;
			if (current?._id === song._id && (playing || view === "queue" || tracks === queue)) toggle();
			else if (view === "queue") start(queue, queue.indexOf(song));
			else start(tracks, at);
		},
		[current, tracks, view, queue, start, toggle, playing],
	);
	const title =
		view === "liked"
			? "Liked tracks"
			: view === "queue"
				? "Play queue"
				: album?.title || (term ? "Search results" : "Explore tracks");
	const spotlight = !term && isCatalog && !albumId && sort === "newest" ? tracks[0] : undefined;
	const pending = isCatalog ? loading && page === 1 : view === "liked" && !ready && !syncFailed;
	const change = (value: string) => {
		setQ(value);
		setPage(1);
	};
	const active = (s: Song) => current?._id === s._id && playing;
	return (
		<div className="discovery">
			<div className="catalog">
				<header className="searchbar">
					<label>
						<Search size={19} />
						<input
							ref={input}
							aria-label="Search tracks or artists"
							placeholder="Search tracks or artists"
							maxLength={80}
							value={q}
							onChange={(e) => change(e.target.value)}
						/>
						{q ? (
							<button aria-label="Clear search" onClick={() => change("")}>
								<X size={18} />
							</button>
						) : (
							<kbd>/</kbd>
						)}
					</label>
					<Topbar />
				</header>
				{spotlight && !pending && !failed && (
					<section
						className="spotlight"
						style={{
							backgroundImage:
								'url("' + spotlightArt(spotlight.imageUrl) + '")',
						}}
					>
						<div>
							<span className="kicker">
								<AudioLines size={16} /> Spotlight
							</span>
							<h1>{spotlight.title}</h1>
							<p>{spotlight.artist}</p>
							<button className="cta" onClick={() => play(0)}>
								{active(spotlight) ? <Pause /> : <Play />}
								{active(spotlight) ? "Pause track" : "Play track"}
							</button>
						</div>
					</section>
				)}
				<div className="sectionTitle">
					<h2>{title}</h2>
					{isCatalog && (
						<button
							className="sort"
							aria-label="Sort by title"
							aria-pressed={sort === "title"}
							onClick={() => {
								setSort(sort === "title" ? "newest" : "title");
								setPage(1);
							}}
						>
							<ArrowDownAZ size={16} />
							{sort === "title" ? "Title" : "Latest"}
						</button>
					)}
				</div>
				{syncFailed && <div className="notice" role="alert">Library sync interrupted. <button onClick={refresh}>Retry sync</button></div>}
				{view === "liked" && localCount > 0 && <div className="notice">
					<button disabled={!ready || importing} onClick={saveGuestLikes}>{importing ? "Saving…" : "Save device likes to account (" + localCount + ")"}</button>
				</div>}
				<div className="albumPills">
					{isCatalog && (
						<>
							<Link to="/" aria-current={!albumId ? "page" : undefined}>
								All tracks
							</Link>
							{albums.map((a) => (
								<Link to={"/albums/" + a._id} key={a._id} aria-current={a._id === albumId ? "page" : undefined}>
									{a.title}
								</Link>
							))}
						</>
					)}
				</div>
				{pending ? (
					<div className="notice" role="status">
						Finding tracks…
					</div>
				) : !failed && !tracks.length && !syncFailed ? (
					<div className="notice" role="status">
						{term
							? "No matching tracks."
							: view === "liked"
								? "Tap a heart to save your first track."
								: "No tracks here yet."}
						{term ? <button onClick={() => change("")}>Clear search</button> : <Link to="/">Discover music</Link>}
					</div>
				) : (
					<ol>
						{tracks.map((song, i) => (
							<Track
								key={song._id}
								song={song}
								index={i}
								liked={likedIds.has(song._id)}
								current={current?._id === song._id}
								playing={active(song)}
								play={play}
								like={toggleLike}
								queue={view === "queue"}
							/>
						))}
					</ol>
				)}
				{failed ? (
					<div className="notice" role="alert">
						Couldn’t load tracks.<button onClick={() => setRetry((n) => n + 1)}>Try again</button>
					</div>
				) : (
					isCatalog &&
					result.nextPage &&
					!pending && (
						<button className="more" disabled={loading} onClick={() => setPage(result.nextPage!)}>
							{loading ? "Loading…" : "Load more · " + tracks.length + " of " + result.total}
						</button>
					)
				)}
			</div>
			{view !== "queue" && <UpNext />}
		</div>
	);
}
