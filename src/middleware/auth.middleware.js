import { clerkClient } from "@clerk/express";
import { createRemoteJWKSet, jwtVerify } from "jose";

export function sessionVerifier({ issuer, origin, keys }) {
	if (!issuer || !origin) throw new Error("Configure CLERK_ISSUER and CLIENT_URL");
	const jwks = keys ?? createRemoteJWKSet(new URL("/.well-known/jwks.json", issuer));
	return async (token, requestOrigin) => {
		if (typeof token !== "string" || token.length > 8192) throw new Error("Invalid session");
		const { payload } = await jwtVerify(token, jwks, {
			issuer,
			algorithms: ["RS256"],
			requiredClaims: ["sub", "sid", "iat", "exp", "nbf"],
		});
		if (
			// Native Clerk sessions can omit azp. Never accept a missing claim from a web origin.
			(requestOrigin !== undefined && requestOrigin !== origin) ||
			(payload.azp !== origin && !(payload.azp === undefined && requestOrigin === undefined)) ||
			payload.sts === "pending" ||
			typeof payload.sid !== "string" ||
			!payload.sid ||
			typeof payload.sub !== "string" ||
			!payload.sub
		)
			throw new Error("Invalid session");
		return { userId: payload.sub, expires: payload.exp * 1000 };
	};
}

export const protectRoute = async (req, res, next) => {
	res.set("Cache-Control", "private, no-store");
	if (!req.app.locals.verifySession) return res.status(401).json({ message: "Sign in required" });
	try {
		const token = req.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
		req.auth = await req.app.locals.verifySession(token, req.get("origin"));
	} catch {
		return res.status(401).json({ message: "Sign in required" });
	}
	next();
};

export const requireAdmin = async (req, res, next) => {
	try {
		const email = process.env.ADMIN_EMAIL;
		if (!email || !process.env.CLERK_SECRET_KEY) return res.sendStatus(403);
		const user = await clerkClient.users.getUser(req.auth.userId);
		const primary = user.primaryEmailAddress;
		if (!email || primary?.verification?.status !== "verified" || primary.emailAddress !== email) {
			return res.status(403).json({ message: "Admin access required" });
		}
		next();
	} catch (error) {
		next(error);
	}
};
