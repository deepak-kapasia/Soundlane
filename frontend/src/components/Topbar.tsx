import { SignedOut, SignInButton, UserButton } from "@clerk/clerk-react";
import { Headphones } from "lucide-react";
import { Link } from "react-router-dom";
import { clerkKey } from "@/lib/config";
import { useAuthStore } from "@/stores/useAuthStore";

export default function Topbar() {
	const isAdmin = useAuthStore((s) => s.isAdmin);
	return (
		<div className="profile">
			{isAdmin && <Link to="/admin">Manage</Link>}
			{clerkKey ? (
				<>
					<SignedOut>
						<SignInButton mode="modal">
							<button className="signin" title="Sync liked tracks and chat with listeners">Sign in</button>
						</SignInButton>
					</SignedOut>
					<UserButton />
				</>
			) : (
				<span className="guest" title="Favorites are saved on this device">
					<Headphones size={17} /> Guest listener
				</span>
			)}
		</div>
	);
}
