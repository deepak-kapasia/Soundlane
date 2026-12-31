import { useAuth } from "@clerk/expo";
import { useHostedAuth } from "@clerk/expo/hosted-auth";
import { useEffect, useCallback, useRef, useState } from "react";
import { AppState, Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { io, Socket } from "socket.io-client";

const hosted = "https://soundlane-api.onrender.com";
export const base = (process.env.EXPO_PUBLIC_SERVER_URL || hosted).replace(/\/$/, "");
export const clerkKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY || "pk_test_aW52aXRpbmctaG9uZXliZWUtODMxMC5jbGVyay5hY2NvdW50cy5kZXYk";
export const canSignIn = base === hosted || !!process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

export type Listener = { clerkId: string; fullName: string };
type Message = { _id: string; content: string; senderId: string; receiverId: string; createdAt: string };

export function useAccount() {
	const { userId, getToken, signOut, isLoaded } = useAuth();
	const { startHostedAuth } = useHostedAuth();
	const [socket, setSocket] = useState<Socket | null>(null);
	const [profile, setProfile] = useState<Listener | null>(null);
	const [online, setOnline] = useState<string[]>([]);
	const [connected, setConnected] = useState(false);
	const current = useRef(getToken);
	current.current = getToken;
	const id = canSignIn ? userId : null;
	const request = useCallback(async (path: string, method = "GET") => {
		if (!id) throw Error("Sign in required");
		const token = await current.current();
		if (!token) throw Error("Session expired");
		const res = await fetch(base + "/api" + path, { method, headers: { Authorization: "Bearer " + token } });
		if (!res.ok) throw Error("Request failed");
		return res.status === 204 ? null : res.json();
	}, [id]);
	useEffect(() => {
		if (!id) return;
		const client = io(base, {
			transports: ["websocket"], forceNew: true, autoConnect: false,
			auth: done => { void current.current({ skipCache: true }).then(token => done({token})).catch(() => done({})); },
		});
		let active = true;
		client.on("connect", () => setConnected(true));
		client.on("listener_profile", setProfile);
		client.on("users_online", setOnline);
		client.on("user_connected", (peer: string) => setOnline(old => Array.from(new Set([...old, peer]))));
		client.on("user_disconnected", (peer: string) => setOnline(old => old.filter(other => other !== peer)));
		client.on("disconnect", reason => {
			setConnected(false);
			setOnline([]);
			if (active && reason === "io server disconnect") client.connect();
		});
		client.on("connect_error", () => {
			if (!client.active) setTimeout(() => { if (active && !client.connected) client.connect(); }, 5000);
		});
		const subscription = AppState.addEventListener("change", state => {
			if (state === "active" && !client.connected) client.connect();
		});
		setSocket(client);
		client.connect();
		return () => {
			active = false;
			subscription.remove();
			client.removeAllListeners().disconnect();
		};
	}, [id]);
	const toggleSession = async () => {
		try {
			if (id) await signOut();
			else if (isLoaded) await startHostedAuth();
		} catch { Alert.alert("Could not update sign-in", "Check your connection and try again."); }
	};
	return { id, socket, request, online, profile, connected, isLoaded, toggleSession };
}

export function Inbox({ account }: { account: ReturnType<typeof useAccount> }) {
	const { socket, profile, request, online, connected, id } = account;
	const [peer, select] = useState<Listener | null>(null);
	const [contacts, setContacts] = useState<Listener[]>([]);
	const [messages, setMessages] = useState<Message[]>([]);
	const [draft, setDraft] = useState("");
	const [sending, setSending] = useState(false);
	const list = useRef<FlatList<Message>>(null);
	useEffect(() => {
		let active = true;
		request("/users").then(users => { if (active) setContacts(users); }).catch(() => {
			if (active && connected) Alert.alert("Could not load listeners");
		});
		return () => { active = false; };
	}, [online, request, connected]);
	useEffect(() => {
		if (!peer || !socket) return;
		let active = true;
		const append = (msg: Message) => {
			if (peer.clerkId !== msg.senderId && peer.clerkId !== msg.receiverId) return;
			setMessages(old => old.some(m => m._id === msg._id) ? old : [...old, msg]);
		};
		socket.on("receive_message", append);
		socket.on("message_sent", append);
		request("/users/messages/" + encodeURIComponent(peer.clerkId)).then((rows: Message[]) => {
			if (active) setMessages(old => [...new Map([...rows,...old].map(m => [m._id,m])).values()]);
		}).catch(() => { if (active && connected) Alert.alert("Could not load messages"); });
		return () => {
			active = false;
			socket.off("receive_message", append);
			socket.off("message_sent", append);
		};
	}, [peer, socket, request, connected]);
	async function send() {
		if (!socket?.connected || !peer || !draft.trim() || sending) return;
		setSending(true);
		try {
			const result = await socket.timeout(10000).emitWithAck("send_message", { receiverId: peer.clerkId, content: draft.trim() });
			if (!result.ok) throw Error();
			setDraft(old => old === draft ? "" : old);
		} catch { Alert.alert("Delivery unconfirmed", "Check the chat before trying again."); }
		finally { setSending(false); }
	}
	return <View style={s.flex}>
		<Text style={s.muted}>{profile?.fullName || "Connecting…"} · {connected ? "Online" : "Reconnecting"}</Text>
		{peer ? <>
			<Pressable style={s.contact} disabled={sending} onPress={() => {select(null);setMessages([]);setDraft("");}}>
				<Text style={s.green}>‹ All listeners</Text><Text style={s.label}>{peer.fullName}</Text>
			</Pressable>
			<FlatList ref={list} style={s.flex} data={messages} keyExtractor={m=>m._id}
				onContentSizeChange={() => list.current?.scrollToEnd()}
				renderItem={({ item }) => <Text style={[s.bubble, item.senderId === id && s.mine]}>{item.content}</Text>} />
			<View style={s.contact}>
				<TextInput style={[s.field,s.flex]} placeholder="Message" accessibilityLabel="Message" placeholderTextColor="#b3b3bd"
					value={draft} maxLength={2000} onChangeText={setDraft} onSubmitEditing={send} />
				<Pressable disabled={!connected || !draft.trim() || sending} onPress={send}><Text style={s.green}>{sending ? "Sending…" : "Send"}</Text></Pressable>
			</View>
		</> : <FlatList data={contacts} keyExtractor={p=>p.clerkId}
			ListEmptyComponent={<Text style={s.muted}>Other listeners will appear here once they sign in.</Text>}
			renderItem={({ item }) => <Pressable style={s.contact} onPress={() => select(item)}>
				<Text style={s.label}>{item.fullName}</Text>
				<Text style={online.includes(item.clerkId) ? s.green : s.muted}>{online.includes(item.clerkId) ? "Online" : "Offline"}</Text>
			</Pressable>} />}
	</View>;
}
const s = StyleSheet.create({
	flex:{flex:1}, contact:{flexDirection:"row", alignItems:"center",justifyContent:"space-between",paddingVertical:14,gap:12},
	label:{fontSize:15,fontWeight:"700",color:"#f3f3f3"},green:{color:"#c9f67a",fontWeight:"700"},muted:{color:"#b3b3bd",paddingVertical:5},
	bubble:{backgroundColor:"#303036",color:"white",alignSelf:"flex-start",maxWidth:"84%",borderRadius:14,padding:12,marginBottom:10},
	mine:{alignSelf:"flex-end",backgroundColor:"#c9f67a",color:"#151815"},
	field:{color:"white",backgroundColor:"#26262b",fontSize:16,borderRadius:20,padding:12}
});
