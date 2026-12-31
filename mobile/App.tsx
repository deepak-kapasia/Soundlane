import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";

type Song = { _id: string; title: string; artist: string; duration: number; imageUrl: string; audioUrl: string };
type Page = { items: Song[]; nextPage: number | null };
const base = (process.env.EXPO_PUBLIC_SERVER_URL || "https://soundlane-api.onrender.com").replace(/\/$/, "");
const fileUrl = (path: string) => (path.startsWith("/") ? base + path : path);
const green = "#c9f67a";
const storageKey = "soundlane.likes." + base;

const Track = memo(function Track({
	song,
	liked,
	current,
	play,
	like,
}: {
	song: Song;
	liked: boolean;
	current: boolean;
	play: (song: Song) => void;
	like: (song: Song) => void;
}) {
	return (
		<View style={s.row}>
			<Pressable
				style={[s.horizontal, s.flex]}
				accessibilityRole="button"
				accessibilityLabel={"Play " + song.title}
				onPress={() => play(song)}
			>
				<Image style={s.cover} source={{ uri: fileUrl(song.imageUrl) }} />
				<View style={s.flex}>
					<Text style={[s.title, current && s.active]} numberOfLines={1}>
						{song.title}
					</Text>
					<Text style={s.sub} numberOfLines={1}>
						{song.artist}
					</Text>
				</View>
			</Pressable>
			<Pressable
				accessibilityRole="button"
				accessibilityLabel={"Like " + song.title}
				accessibilityState={{ selected: liked }}
				style={s.icon}
				onPress={() => like(song)}
			>
				<Ionicons name={liked ? "heart" : "heart-outline"} size={22} color={liked ? green : "#aaaab3"} />
			</Pressable>
		</View>
	);
});

function Library() {
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const [result, setResult] = useState<Page>({ items: [], nextPage: null });
	const [queue, setQueue] = useState<Song[]>([]);
	const [index, setIndex] = useState(0);
	const [favorites, setFavorites] = useState<Song[]>([]);
	const [hydrated, setHydrated] = useState(false);
	const [likedOnly, setLikedOnly] = useState(false);
	const [failed, setFailed] = useState(false);
	const [storageError, setStorageError] = useState(false);
	const [loading, setLoading] = useState(true);
	const [retry, setRetry] = useState(0);
	const [playerError, setPlayerError] = useState(false);
	const player = useAudioPlayer(null);
	const status = useAudioPlayerStatus(player);
	const song = queue[index];
	useEffect(() => {
		void setAudioModeAsync({ playsInSilentMode: true }).catch(() => setPlayerError(true));
		void AsyncStorage.getItem(storageKey)
			.then((value) => {
				const list = JSON.parse(value || "[]");
				if (Array.isArray(list)) setFavorites(list.filter((s) => s?._id && s.audioUrl && s.imageUrl));
			})
			.catch(() => setStorageError(true))
			.finally(() => setHydrated(true));
	}, []);
	useEffect(() => {
		if (hydrated)
			void AsyncStorage.setItem(storageKey, JSON.stringify(favorites)).catch(() => setStorageError(true));
	}, [favorites, hydrated]);
	useEffect(() => {
		if (likedOnly) return;
		const controller = new AbortController();
		setLoading(true);
		setFailed(false);
		const timer = setTimeout(
			async () => {
				try {
					const res = await fetch(
						base + "/api/songs/search?limit=6&page=" + page + "&q=" + encodeURIComponent(query.trim()),
						{ signal: controller.signal },
					);
					if (!res.ok) throw Error();
					const data: Page = await res.json();
					if (!controller.signal.aborted)
						setResult((r) => ({ ...data, items: page === 1 ? data.items : [...r.items, ...data.items] }));
				} catch {
					if (!controller.signal.aborted) setFailed(true);
				} finally {
					if (!controller.signal.aborted) setLoading(false);
				}
			},
			query ? 280 : 0,
		);
		return () => {
			controller.abort();
			clearTimeout(timer);
		};
	}, [query, page, likedOnly, retry]);
	const list = useMemo(
		() =>
			likedOnly
				? favorites.filter((t) => (t.title + " " + t.artist).toLowerCase().includes(query.trim().toLowerCase()))
				: result.items,
		[likedOnly, favorites, query, result],
	);
	const ids = useMemo(() => new Set(favorites.map((t) => t._id)), [favorites]);
	const like = useCallback(
		(item: Song) => {
			if (hydrated)
				setFavorites((prev) =>
					prev.some((t) => t._id === item._id) ? prev.filter((t) => t._id !== item._id) : [item, ...prev],
				);
		},
		[hydrated],
	);
	const start = useCallback(
		(items: Song[], i: number) => {
			if (!items[i]) return;
			try {
				setPlayerError(false);
				player.replace({ uri: fileUrl(items[i].audioUrl) });
				player.play();
				setQueue(items);
				setIndex(i);
			} catch {
				setPlayerError(true);
			}
		},
		[player],
	);
	const toggle = useCallback(() => {
		if (player.playing) player.pause();
		else if (player.duration && player.currentTime >= player.duration - 0.05)
			void player.seekTo(0).then(() => player.play());
		else player.play();
	}, [player]);
	const play = useCallback(
		(item: Song) => {
			if (song?._id === item._id) toggle();
			else start(list, list.indexOf(item));
		},
		[list, start, toggle, song],
	);
	useEffect(() => {
		const events = player.addListener("playbackStatusUpdate", (state) => {
			if (state.didJustFinish && index + 1 < queue.length) start(queue, index + 1);
			if (state.playbackState === "error") setPlayerError(true);
		});
		return () => events.remove();
	}, [player, start, index, queue]);
	return (
		<SafeAreaView style={s.screen}>
			<View style={s.horizontal}>
				<Ionicons name="pulse" size={32} color={green} />
				<Text style={s.brand}>Soundlane</Text>
			</View>
			<View style={s.tabs}>
				{["Discover", "Liked tracks"].map((item, i) => (
					<Pressable
						key={item}
						accessibilityRole="tab"
						accessibilityState={{ selected: likedOnly === !!i }}
						onPress={() => {
							setPage(1);
							setQuery("");
							setLikedOnly(!!i);
						}}
						style={s.tab}
					>
						<Text style={[s.title, likedOnly === !!i && s.active]}>{item}</Text>
					</Pressable>
				))}
			</View>
			<TextInput
				placeholder="Search tracks or artists"
				accessibilityLabel="Search tracks or artists"
				placeholderTextColor="#b3b3bd"
				value={query}
				maxLength={80}
				clearButtonMode="while-editing"
				style={s.input}
				onChangeText={(v) => {
					setQuery(v);
					setPage(1);
				}}
			/>
			{storageError && <Text style={s.sub}>Device storage unavailable. Changes may only last this session.</Text>}
			{!likedOnly && failed && (
				<Pressable style={s.tab} onPress={() => setRetry((n) => n + 1)}>
					<Text style={s.active}>Can’t reach the catalog. Tap to retry.</Text>
				</Pressable>
			)}
			<FlatList
				style={s.flex}
				keyboardShouldPersistTaps="handled"
				data={!likedOnly && loading && page === 1 ? [] : list}
				keyExtractor={(t) => t._id}
				renderItem={({ item }) => (
					<Track song={item} play={play} like={like} liked={ids.has(item._id)} current={song?._id === item._id} />
				)}
				ListEmptyComponent={
					!likedOnly && loading ? (
						<ActivityIndicator color={green} />
					) : (
						<Text style={s.sub}>
							{likedOnly && !query ? "Tap a heart to save tracks on this device." : "No matching tracks."}
						</Text>
					)
				}
				ListFooterComponent={
					!likedOnly && result.nextPage && !failed ? (
						<Pressable style={s.tab} disabled={loading} onPress={() => setPage(result.nextPage!)}>
							<Text style={s.active}>{loading ? "Loading…" : "Load more"}</Text>
						</Pressable>
					) : undefined
				}
			/>
			{playerError && <Text style={s.sub}>Audio unavailable. Try another track.</Text>}
			{song && (
				<View style={s.player}>
					<View style={s.horizontal}>
						<View style={s.flex}>
							<Text style={s.title} numberOfLines={1}>
								{song.title}
							</Text>
							<Text style={s.sub}>{song.artist}</Text>
						</View>
						<Pressable
							style={s.icon}
							accessibilityLabel="Previous"
							disabled={!index}
							onPress={() => start(queue, index - 1)}
						>
							<Ionicons name="play-skip-back" color={!index ? "gray" : "white"} size={20} />
						</Pressable>
						<Pressable style={s.icon} accessibilityLabel={status.playing ? "Pause" : "Play"} onPress={toggle}>
							<Ionicons name={status.playing ? "pause-circle" : "play-circle"} color={green} size={42} />
						</Pressable>
						<Pressable
							style={s.icon}
							accessibilityLabel="Next"
							disabled={!queue[index + 1]}
							onPress={() => start(queue, index + 1)}
						>
							<Ionicons name="play-skip-forward" color={queue[index + 1] ? "white" : "gray"} size={20} />
						</Pressable>
					</View>
					<View style={s.bar}>
						<View
							style={[
								s.fill,
								{
									width: (Math.min(100, (100 * status.currentTime) / (status.duration || 1)) +
										"%") as `${number}%`,
								},
							]}
						/>
					</View>
				</View>
			)}
		</SafeAreaView>
	);
}
export default function App() {
	return (
		<SafeAreaProvider>
			<Library />
		</SafeAreaProvider>
	);
}
const s = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#101012", paddingHorizontal: 18, paddingTop: 12 },
	flex: { flex: 1 },
	horizontal: { flexDirection: "row", alignItems: "center", gap: 10 },
	brand: { color: "white", fontSize: 26, fontWeight: "800", letterSpacing: -1 },
	tabs: { flexDirection: "row", marginVertical: 12, gap: 10 },
	tab: { padding: 12, alignItems: "center", borderRadius: 12, backgroundColor: "#202024" },
	title: { color: "white", fontWeight: "700", fontSize: 16 },
	sub: { color: "#acacb5", fontSize: 13, marginTop: 4 },
	active: { color: green },
	input: {
		color: "white",
		padding: 14,
		fontSize: 16,
		borderRadius: 24,
		backgroundColor: "#222227",
		marginBottom: 12,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		paddingVertical: 10,
		borderBottomWidth: 1,
		borderColor: "#242428",
	},
	cover: { width: 54, height: 54, borderRadius: 10 },
	icon: { alignItems: "center", justifyContent: "center", width: 44, height: 44 },
	player: { padding: 12, borderRadius: 16, backgroundColor: "#242428", marginBottom: 8 },
	bar: { height: 3, marginTop: 12, backgroundColor: "#474752" },
	fill: { height: 3, backgroundColor: green },
});
