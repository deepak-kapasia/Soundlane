import { protectRoute } from "../middleware/auth.middleware.js";
import { Router } from "express";
import { authCallback } from "../controller/auth.controller.js";

const router = Router();

router.post("/callback", protectRoute, authCallback);

export default router;
