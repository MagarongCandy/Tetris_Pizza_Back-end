import jwt from "jsonwebtoken";
import pool from "../services/database.js";
import dotenv from "dotenv";

dotenv.config();

const getMe = async (req, res) => {
  if (req.method !== "GET") {
    return res.status(405).json({ message: "Method Not Allowed" });
  }

  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded.userId;

    const { rows } = await pool.query(
      'SELECT user_id as "userId", full_name AS "fullName", email, phone_number AS "phoneNumber", coins AS "balance", role FROM users WHERE user_id = $1',
      [userId],
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    const user = rows[0];

    res.status(200).json({
      userId: user.userId,
      fullName: user.fullName,
      email: user.email,
      phoneNumber: user.phoneNumber,
      balance: user.balance,
      role: user.role,
    });
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({ message: "Invalid or expired token" });
    }
    console.error(error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// Update user profile
const updateUser = async (req, res) => {
  if (req.method !== "PATCH") {
    return res.status(405).json({ message: "Method Not Allowed" });
  }

  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded.userId;
    const { fullName, phoneNumber } = req.body;

    // Validate input
    if (!fullName && !phoneNumber) {
      return res.status(400).json({
        message: "กรุณาระบุข้อมูลที่ต้องการอัปเดต (fullName หรือ phoneNumber)",
      });
    }

    // Check if phone number already exists (if being updated)
    if (phoneNumber) {
      const existingUser = await pool.query(
        "SELECT user_id FROM users WHERE phone_number = $1 AND user_id != $2",
        [phoneNumber, userId],
      );

      if (existingUser.rows.length > 0) {
        return res
          .status(409)
          .json({ message: "เบอร์โทรศัพท์นี้มีการใช้งานแล้ว" });
      }
    }

    // Build the update query dynamically based on provided fields
    const updateFields = [];
    const queryParams = [];
    let paramIndex = 1;

    if (fullName) {
      updateFields.push(`full_name = $${paramIndex++}`);
      queryParams.push(fullName.trim());
    }

    if (phoneNumber) {
      updateFields.push(`phone_number = $${paramIndex++}`);
      queryParams.push(phoneNumber.trim());
    }

    // Add updated_at and user_id to query params
    updateFields.push(`updated_at = NOW()`);
    queryParams.push(userId);

    const query = `
      UPDATE users
      SET ${updateFields.join(", ")}
      WHERE user_id = $${paramIndex}
      RETURNING
        user_id as "userId",
        email,
        full_name as "fullName",
        phone_number as "phoneNumber",
        created_at as "createdAt",
        updated_at as "updatedAt"
    `;

    const { rows } = await pool.query(query, queryParams);

    if (rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบผู้ใช้" });
    }

    res.status(200).json({
      message: "อัปเดตข้อมูลเรียบร้อยแล้ว",
      user: rows[0],
    });
  } catch (error) {
    console.error("Error updating user:", error);
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({ message: "Invalid or expired token" });
    }
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการอัปเดตข้อมูลผู้ใช้" });
  }
};

export { getMe, updateUser };
