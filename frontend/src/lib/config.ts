export const isPages = import.meta.env.MODE === "pages";
export const clerkKey = isPages || import.meta.env.MODE === "demo" ? undefined : import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
export const assetBase = import.meta.env.BASE_URL;
