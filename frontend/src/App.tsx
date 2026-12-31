import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import HomePage from "./pages/home/HomePage";
import AuthCallbackPage from "./pages/auth-callback/AuthCallbackPage";
import { AuthenticateWithRedirectCallback } from "@clerk/clerk-react";
import MainLayout from "./layout/MainLayout";
import { Toaster } from "react-hot-toast";
import NotFoundPage from "./pages/404/NotFoundPage";
import { clerkKey, isPages } from "@/lib/config";
import { useAuthStore } from "./stores/useAuthStore";

const Admin = lazy(() => import("./pages/admin/AdminPage"));
const Chat = lazy(() => import("./pages/chat/ChatPage"));
export default function App() {
	const signedIn = useAuthStore((s) => !!s.userId);
	return (
		<>
			<Suspense fallback={<div className="notice">Loading…</div>}>
				<Routes>
					{clerkKey && !isPages && (
						<>
							<Route
								path="/sso-callback"
								element={<AuthenticateWithRedirectCallback signUpForceRedirectUrl="/auth-callback" />}
							/>
							<Route path="/auth-callback" element={<AuthCallbackPage />} />
							{signedIn && <Route path="/admin" element={<Admin />} />}
						</>
					)}
					<Route element={<MainLayout />}>
						<Route path="/" element={<HomePage />} />
						<Route path="/liked" element={<HomePage view="liked" />} />
						<Route path="/queue" element={<HomePage view="queue" />} />
						<Route path="/albums/:albumId" element={<HomePage />} />
						{signedIn && <Route path="/chat" element={<Chat />} />}
						<Route path="*" element={<NotFoundPage />} />
					</Route>
				</Routes>
			</Suspense>
			<Toaster position="top-center" toastOptions={{ style: { background: "#26282b", color: "white" } }} />
		</>
	);
}
