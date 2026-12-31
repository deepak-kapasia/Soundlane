import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import "./index.css";
import "./soundlane.css";
import App from "./App";
import { ClerkProvider } from "@clerk/clerk-react";
import { BrowserRouter, HashRouter } from "react-router-dom";
import AuthProvider from "./providers/AuthProvider";

import { clerkKey as key, isPages, assetBase } from "./lib/config";

const Router = isPages ? HashRouter : BrowserRouter;
createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<Router>
			{key ? (
				<ClerkProvider publishableKey={key} afterSignOutUrl={assetBase} signInForceRedirectUrl={assetBase} signUpForceRedirectUrl={assetBase}>
					<AuthProvider>
						<App />
					</AuthProvider>
				</ClerkProvider>
			) : (
				<App />
			)}
		</Router>
	</StrictMode>,
);
