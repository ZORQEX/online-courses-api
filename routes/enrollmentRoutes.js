import { Router } from "express";
import * as enrollments from "../controllers/enrollmentController.js";
import { requireAuth } from "../middleware/auth.js";

export const enrollmentRoutes = Router();

enrollmentRoutes.get("/my", requireAuth, enrollments.listOwn);
