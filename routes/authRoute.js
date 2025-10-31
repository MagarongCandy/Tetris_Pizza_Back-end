import express from "express";
import multer from "multer"; // 1. Import Multer
import path from "path";     // 2. Import Path (มากับ Node.js)
import * as authController from "../controllers/authController.js";
import { updateUser } from "../controllers/meController.js";
import { authorize } from "../middleware/auth.js";

const router = express.Router();

// --- 3. ตั้งค่า Multer Storage ---
// (แนะนำให้สร้างโฟลเดอร์ 'uploads' ที่ root ของโปรเจกต์)
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/'); // บอกว่าให้เซฟไฟล์ไว้ที่โฟลเดอร์ 'uploads'
  },
  filename: function (req, file, cb) {
    // สร้างชื่อไฟล์ใหม่ที่ไม่ซ้ำกัน (เช่น: profileImage-1678886512345.jpg)
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ storage: storage });
// ------------------------------


// Public routes
router.post("/register", authController.register);
router.post("/login", authController.login);

// Protected routes (require authentication)
router.patch(
  "/update-profile", 
  authorize(), 
  // 4. เพิ่ม Middleware ของ Multer
  // 'profileImage' ต้องตรงกับ key ที่ตั้งใน FormData (ที่ผมบอกไว้ใน Frontend)
  upload.single('profileImage'), 
  updateUser
);
router.patch("/change-password", authController.changePassword);

export default router;