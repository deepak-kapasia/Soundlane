import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { Inbox, base, clerkKey, canSignIn, useAccount } from "./account";
import { Alert, AppState, KeyboardAvoidingView, Platform, ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";

type Song = { _id: string; title: string; artist: string; duration: number; imageUrl: string; audioUrl: string };
type Page = { items: Song[]; nextPage: number | null };
const fileUrl = (path: string) => (path.startsWith("/") ? base + path : path);
const green = "#c9f67a";
const storageKey = "soundlane.likes." + base;
const oldMedia = "https://deepak-kapasia.github.io/Spotify-clone/";
const restoreMedia = (url: string) => url.startsWith(oldMedia)
	? "https://deepak-kapasia.github.io/Soundlane/" + url.slice(oldMedia.length)
	: url;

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
	const account = useAccount();
	const { id, request, socket } = account;
	const [chat, setChat] = useState(false);
	const revision = useRef(0);
	const busy = useRef(new Set<string>());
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
		if (id) return;
		void AsyncStorage.getItem(storageKey)
			.then((value) => {
				const list = JSON.parse(value || "[]");
				if (Array.isArray(list)) setFavorites(list
					.filter((s) => s?._id && typeof s.audioUrl === "string" && typeof s.imageUrl === "string")
					.map((s) => ({ ...s, audioUrl: restoreMedia(s.audioUrl), imageUrl: restoreMedia(s.imageUrl) })));
			})
			.catch(() => setStorageError(true))
			.finally(() => setHydrated(true));
	}, [id]);
	const sync = useCallback(async () => {
		if (!id) return;
		const rev = ++revision.current;
		try {
			const rows = await request("/library");
			if (revision.current === rev) {
				setFavorites(rows);
				setHydrated(true);
				setStorageError(false);
			}
		} catch { if (revision.current === rev) setStorageError(true); }
	}, [request, id]);
	useEffect(() => {
		if (!id) return;
		void sync();
		socket?.on("connect", sync);
		socket?.on("library_changed", sync);
		const sub = AppState.addEventListener("change", state => { if (state === "active") void sync(); });
		return () => { sub.remove(); socket?.off("connect", sync); socket?.off("library_changed", sync); };
	}, [id, socket, sync]);
	useEffect(() => {
		if (hydrated && !id)
			void AsyncStorage.setItem(storageKey, JSON.stringify(favorites)).catch(() => setStorageError(true));
	}, [favorites, hydrated, id]);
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
	const like = useCallback(async (item: Song) => {
		if (!hydrated) { void sync(); return; }
		if (busy.current.has(item._id)) return;
		busy.current.add(item._id);
		try {
			if (id) {
				await request("/library/" + item._id, ids.has(item._id) ? "DELETE" : "PUT");
				await sync();
			} else {
				setFavorites(prev => prev.some(t => t._id === item._id) ? prev.filter(t => t._id !== item._id) : [item, ...prev]);
			}
		} catch { Alert.alert("Could not save this change"); }
		finally { busy.current.delete(item._id); }
	}, [id, request, hydrated, ids, sync]);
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
			<KeyboardAvoidingView style={s.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
			<View style={s.horizontal}>
				<Ionicons name="pulse" size={32} color={green} />
				<Text style={[s.brand, s.flex]}>Soundlane</Text>
				{canSignIn && <Pressable accessibilityRole="button" disabled={!account.isLoaded} style={s.tab} onPress={account.toggleSession}>
					<Text style={s.active}>{id ? "Sign out" : "Sign in"}</Text>
				</Pressable>}
			</View>
			<View style={s.tabs}>
				{["Discover", "Liked tracks"].map((item, i) => (
					<Pressable
						key={item}
						accessibilityRole="tab"
						accessibilityState={{ selected: !chat && likedOnly === !!i }}
						onPress={() => {
							setPage(1);
							setQuery("");
							setChat(false);
							setLikedOnly(!!i);
						}}
						style={s.tab}
					>
						<Text style={[s.title, !chat && likedOnly === !!i && s.active]}>{item}</Text>
					</Pressable>
				))}
				{id && <Pressable accessibilityRole="tab" accessibilityState={{selected:chat}} style={s.tab} onPress={()=>setChat(true)}>
					<Text style={[s.title, chat && s.active]}>Chat</Text>
				</Pressable>}
			</View>
			{chat ? <Inbox account={account} /> : <>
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
			{id && storageError && <Pressable onPress={sync}><Text style={s.active}>Library sync interrupted. Tap to retry.</Text></Pressable>}
			{!id && storageError && <Text style={s.sub}>Device storage unavailable. Changes may only last this session.</Text>}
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
							{likedOnly && !query ? "Tap a heart to save tracks." : "No matching tracks."}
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
			</>}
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
			</KeyboardAvoidingView>
		</SafeAreaView>
	);
}
function AccountLibrary() {
	const { userId } = useAuth();
	return <Library key={userId ?? "guest"} />;
}
export default function App() {
	return (
		<SafeAreaProvider>
			<ClerkProvider publishableKey={clerkKey} tokenCache={tokenCache}>
				<AccountLibrary />
			</ClerkProvider>
		</SafeAreaProvider>
	);
}
const s = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#101012", paddingHorizontal: 18, paddingTop: 12 },
	flex: { flex: 1 },
	horizontal: { flexDirection: "row", alignItems: "center", gap: 10 },
	brand: { color: "white", fontSize: 26, fontWeight: "800", letterSpacing: -1 },
	tabs: { flexDirection: "row", marginVertical: 12, gap: 10 },
	tab: { padding: 10, alignItems: "center", borderRadius: 12, backgroundColor: "#202024" },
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
