import { SignedOut, UserButton } from "@clerk/clerk-react";
import { Headphones } from "lucide-react";
import { Link } from "react-router-dom";
import SignInOAuthButtons from "./SignInOAuthButtons";
import { useAuthStore } from "@/stores/useAuthStore";

export default function Topbar() {
	const isAdmin = useAuthStore((s) => s.isAdmin);
	return (
		<div className="profile">
			{isAdmin && <Link to="/admin">Manage</Link>}
			{import.meta.env.MODE !== "demo" && import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ? (
				<>
					<SignedOut>
						<SignInOAuthButtons />
					</SignedOut>
					<UserButton />
				</>
			) : (
				<span title="Favorites are saved on this device">
					<Headphones size={17} /> Guest listener
				</span>
			)}
		</div>
	);
}
