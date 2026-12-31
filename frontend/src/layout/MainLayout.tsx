import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Compass, Heart, ListMusic, MessageCircle, Users } from "lucide-react";
import { useState } from "react";
import { useChatStore } from "@/stores/useChatStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { assetBase } from "@/lib/config";
import { useLibrary } from "./library";
import FriendsActivity from "./components/FriendsActivity";
import { PlaybackControls } from "./components/PlaybackControls";

export default function MainLayout() {
	const library = useLibrary();
	const { pathname } = useLocation();
	const userId = useAuthStore((s) => s.userId);
	const unread = useChatStore(s => s.unread.size);
	const [friends, setFriends] = useState(false);
	return (
		<div className="lane">
			<aside className="rail">
				<NavLink to="/" className="brand">
					<img alt="" src={assetBase + "mark.svg"} />
					Soundlane
				</NavLink>
				<nav aria-label="Music">
					<NavLink to="/">
						<Compass />
						Discover
					</NavLink>
					<NavLink to="/liked">
						<Heart />
						Liked tracks <small>{library.liked.length}</small>
					</NavLink>
					<NavLink to="/queue">
						<ListMusic />
						Queue
					</NavLink>
					{userId && (
						<NavLink to="/chat">
							<MessageCircle />
							Chat {unread > 0 && <i aria-label="New message" className="newMessage" />}
						</NavLink>
					)}
					{userId && (
						<button aria-label="Friends" onClick={() => setFriends((v) => !v)}>
							<Users />
							Friends
						</button>
					)}
				</nav>
				<div className="albums">
					<h2>Albums</h2>
					{library.albums.map((album) => (
						<NavLink to={"/albums/" + album._id} key={album._id}>
							<img src={album.imageUrl} alt="" />
							<span>
								{album.title}
								<small>{album.artist}</small>
							</span>
						</NavLink>
					))}
				</div>
			</aside>
			<section className="workspace" key={pathname}>
				<Outlet context={library} />
			</section>
			{friends && userId && (
				<aside className="friends">
					<button onClick={() => setFriends(false)}>Close</button>
					<FriendsActivity />
				</aside>
			)}
			<PlaybackControls />
		</div>
	);
}
