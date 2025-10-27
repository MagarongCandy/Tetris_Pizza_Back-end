import express from "express";
import { getAllUsers, updateUserRoleAndCoins, deleteUser, addBalance } from "../controllers/userController.js";
import { authorize } from "../middleware/auth.js";

const router = express.Router();

// GET /api/users - Get all users with pagination (Admin only)
router.get("/", authorize(["admin"]), getAllUsers);

// PUT /api/users/:userId - Update user role and coins (Admin only)
router.put(
  "/:userId",
  authorize(["admin"]),
  updateUserRoleAndCoins,
);

// DELETE /api/users/:userId - Delete a user by ID (Admin only)
router.delete("/:userId", authorize(["admin"]), deleteUser);

// PATCH /api/users/:userId/balance - Add balance to a user's account (Admin only)
router.patch("/:userId/balance", authorize(["admin"]), addBalance);

export default router;
