import express from "express";
import * as authController from "../controllers/authController.js";
import { updateUser } from "../controllers/meController.js";
import { authorize } from "../middleware/auth.js";

const router = express.Router();

// Public routes
router.post("/register", authController.register);
router.post("/login", authController.login);

// Protected routes (require authentication)
router.patch("/update-profile", authorize(), updateUser);
router.patch("/change-password", authController.changePassword);

export default router;
