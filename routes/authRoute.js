import express from "express";
import * as authController from "../controllers/authController.js";
import { updateUser } from "../controllers/meController.js";

const router = express.Router();

router.post("/register", authController.register);
router.post("/login", authController.login);
router.patch("/update-profile", updateUser);
router.patch("/change-password", authController.changePassword);

export default router;
