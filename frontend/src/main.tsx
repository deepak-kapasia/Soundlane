import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import "./index.css";
import "./soundlane.css";
import App from "./App";
import { ClerkProvider } from "@clerk/clerk-react";
import { BrowserRouter } from "react-router-dom";
import AuthProvider from "./providers/AuthProvider";

const key = import.meta.env.MODE !== "demo" && import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<BrowserRouter>
			{key ? (
				<ClerkProvider publishableKey={key} afterSignOutUrl="/">
					<AuthProvider>
						<App />
					</AuthProvider>
				</ClerkProvider>
			) : (
				<App />
			)}
		</BrowserRouter>
	</StrictMode>,
);
