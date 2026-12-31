export const isPages = import.meta.env.MODE === "pages";
export const assetBase = import.meta.env.BASE_URL;
export const clerkKey = import.meta.env.MODE === "demo" ? undefined : import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
export const apiBase = isPages ? import.meta.env.VITE_CATALOG_URL : "/api";
export const socketOrigin = apiBase ? new URL(apiBase, location.origin).origin : location.origin;
