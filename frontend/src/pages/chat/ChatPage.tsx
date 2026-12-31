import { ArrowLeft, MessagesSquare, RefreshCw, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Topbar from "@/components/Topbar";
import { useChatStore } from "@/stores/useChatStore";
import { useAuthStore } from "@/stores/useAuthStore";
import "./chat.css";

const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function Composer({ peer }: { peer: string }) {
	const [draft, setDraft] = useState("");
	const [pending, setPending] = useState(false);
	const connected = useChatStore((s) => s.connected);
	const send = useChatStore((s) => s.sendMessage);
	const input = useRef<HTMLInputElement>(null);
	return <form className="compose" onSubmit={async e => {
		e.preventDefault();
		if (!draft.trim() || pending || !connected) return;
		setPending(true);
		const sent = await send(peer, draft.trim());
		if (sent) setDraft(value => value === draft ? "" : value);
		setPending(false);
		input.current?.focus();
	}}>
		<input ref={input} aria-label="Message" value={draft} placeholder={connected ? "Write a message" : "Reconnecting…"}
			onChange={e => setDraft(e.target.value)} maxLength={2000} />
		<button aria-label="Send message" disabled={!draft.trim() || pending || !connected}><Send size={18}/></button>
	</form>;
}

export default function ChatPage() {
	const { users, selectedUser: peer, messages, connected, profile, isLoading, unread,
		setSelectedUser, fetchUsers, onlineUsers } = useChatStore();
	const self = useAuthStore(s => s.userId);
	const [filter, setFilter] = useState("");
	const timeline = useRef<HTMLDivElement>(null);
	useEffect(() => {
		void fetchUsers();
		return () => setSelectedUser(null);
	}, [fetchUsers, setSelectedUser]);
	useEffect(() => {
		const box = timeline.current;
		if (box) box.scrollTop = box.scrollHeight;
	}, [messages]);
	const contacts = users.filter(u => u.fullName.toLowerCase().includes(filter.trim().toLowerCase()))
		.sort((a,b) => Number(onlineUsers.has(b.clerkId)) - Number(onlineUsers.has(a.clerkId)));
	return <main className={"chatPage" + (peer ? " chatting" : "")}>
		<header className="chatBar">
			<div><h1>Chat</h1><small>{profile ? "You’re " + profile.fullName : "Connecting…"} · {connected ? "Online" : "Reconnecting"}</small></div>
			<Topbar />
		</header>
		<div className="chatFrame">
			<aside className="contacts">
				<div className="filterLine">
					<input placeholder="Find a listener" aria-label="Find a listener" value={filter} onChange={e => setFilter(e.target.value)} />
					<button onClick={fetchUsers} aria-label="Refresh listeners"><RefreshCw size={16}/></button>
				</div>
				{!contacts.length && <p className="notice">{isLoading ? "Loading…" : filter ? "No listeners match." : "Other listeners will appear here when they sign in."}</p>}
				{contacts.map(u => <button key={u.clerkId} className="contact" aria-label={u.fullName}
					aria-pressed={peer?.clerkId === u.clerkId} onClick={() => { if (u.clerkId !== peer?.clerkId) setSelectedUser(u); }}>
					<span className="monogram">{u.fullName.slice(-2)}</span>
					<div><b>{u.fullName}</b><small className={onlineUsers.has(u.clerkId) ? "available" : ""}>
						{onlineUsers.has(u.clerkId) ? "Online" : "Offline"}</small></div>
					{unread.has(u.clerkId) && <i aria-label="New message" />}
				</button>)}
			</aside>
			{peer ? <section className="thread">
				<header><button aria-label="All listeners" onClick={() => setSelectedUser(null)}><ArrowLeft size={18}/></button>
					<div><b>{peer.fullName}</b><small>{onlineUsers.has(peer.clerkId) ? "Online" : "Offline"}</small></div></header>
				<div ref={timeline} className="timeline" role="log" aria-label="Conversation">
					{!messages.length && <p className="notice">Start a conversation with {peer.fullName}.</p>}
					{messages.map(m => <article key={m._id} className={m.senderId === self ? "mine" : ""}>
						<p>{m.content}</p><time dateTime={m.createdAt}>{clock.format(new Date(m.createdAt))}</time>
					</article>)}
				</div>
				<Composer key={peer.clerkId} peer={peer.clerkId}/>
			</section> : <section className="chatEmpty"><MessagesSquare size={38}/>
				<h2>Direct messages</h2><p>Choose a listener to chat. Share your listener name with a friend so they can find you.</p></section>}
		</div>
	</main>;
}
