import express from "express";
import * as userController from "../controllers/userController.js";
import { authorize } from "../middleware/auth.js";

const router = express.Router();

// GET /api/users - Get all users with pagination (Admin only)
router.get("/", authorize(["admin"]), userController.getAllUsers);

// PUT /api/users/:userId - Update user role and coins (Admin only)
router.put(
  "/:userId",
  authorize(["admin"]),
  userController.updateUserRoleAndCoins,
);

// DELETE /api/users/:userId - Delete a user by ID (Admin only)
router.delete("/:userId", authorize(["admin"]), userController.deleteUser);

export default router;
