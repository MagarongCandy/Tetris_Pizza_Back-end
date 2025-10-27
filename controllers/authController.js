// ✅ นำเข้าโมดูลที่จำเป็น
import crypto from "crypto";
import jwt from "jsonwebtoken";
import database from "../services/database.js";
import auditLogService from "../services/auditLogService.js";

// 🧠 ค่าคงที่สำหรับตั้งค่าการเข้ารหัสรหัสผ่าน
const ITERATIONS = Number(process.env.PBKDF2_ITERATIONS ?? 150000);
const KEY_LENGTH = Number(process.env.PBKDF2_KEY_LENGTH ?? 64);
const DIGEST = process.env.PBKDF2_DIGEST ?? "sha512";

// 🔒 ฟังก์ชันสร้าง hash ของรหัสผ่าน (ใช้ PBKDF2)
function deriveHash(password, salt) {
  return crypto
    .pbkdf2Sync(password, salt, ITERATIONS, KEY_LENGTH, DIGEST)
    .toString("hex");
}

// 🧩 ฟังก์ชันตรวจสอบความเท่ากันของ hash แบบปลอดภัย (ป้องกัน timing attack)
function timingSafeEquals(expected, actual) {
  const expectedBuffer = Buffer.from(expected, "hex");
  const actualBuffer = Buffer.from(actual, "hex");

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
}

// 🧹 ฟังก์ชันล้างค่า string ที่เป็น null / ว่าง
function sanitizeOptionalString(value) {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

// 📅 ฟังก์ชันแปลงค่าวันเกิด (birthdate) ให้เป็น ISO format (YYYY-MM-DD)
function parseOptionalBirthdate(rawValue) {
  if (rawValue === undefined || rawValue === null) return null;

  if (rawValue instanceof Date) {
    if (Number.isNaN(rawValue.getTime())) return null;
    return rawValue.toISOString().slice(0, 10);
  }

  if (typeof rawValue !== "string") return null;

  const trimmed = rawValue.trim();
  if (trimmed.length === 0) return null;

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;

  return parsed.toISOString().slice(0, 10);
}

// ✅ ฟังก์ชันสมัครสมาชิก (Register)
export async function register(req, res) {
  const { email, password, fullName, phoneNumber, gender, birthdate, order_type } = // Add order_type
    req.body ?? {};

  // ตรวจว่ามีอีเมลและรหัสผ่านไหม
  if (typeof email !== "string" || typeof password !== "string") {
    return res.status(400).json({ message: "กรุณากรอกอีเมลและรหัสผ่าน" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const trimmedPassword = password.trim();

  if (normalizedEmail.length === 0 || trimmedPassword.length === 0) {
    return res
      .status(400)
      .json({ message: "อีเมลหรือรหัสผ่านต้องไม่เว้นว่าง" });
  }

  try {
    // ตรวจสอบว่าอีเมลนี้มีอยู่แล้วหรือยัง
    const existingUser = await database.query(
      "SELECT user_id FROM users WHERE email = $1",
      [normalizedEmail],
    );

    if (existingUser.rowCount > 0) {
      return res.status(409).json({ message: "อีเมลนี้มีการลงทะเบียนแล้ว" });
    }

    // ตรวจสอบว่าชื่อ-นามสกุลนี้มีอยู่แล้วหรือไม่
    const normalizedFullName = sanitizeOptionalString(fullName);
    if (normalizedFullName) {
      const existingFullNameUser = await database.query(
        "SELECT user_id FROM users WHERE full_name = $1",
        [normalizedFullName],
      );

      if (existingFullNameUser.rowCount > 0) {
        return res
          .status(409)
          .json({ message: "ชื่อ-นามสกุลนี้มีการใช้งานแล้ว" });
      }
    }

    // ตรวจสอบว่าเบอร์โทรศัพท์นี้มีอยู่แล้วหรือไม่ (ถ้ามีการระบุเบอร์)
    const normalizedPhone = sanitizeOptionalString(phoneNumber);
    if (normalizedPhone) {
      const existingPhoneUser = await database.query(
        "SELECT user_id FROM users WHERE phone_number = $1",
        [normalizedPhone],
      );

      if (existingPhoneUser.rowCount > 0) {
        return res
          .status(409)
          .json({ message: "เบอร์โทรศัพท์นี้มีการใช้งานแล้ว" });
      }
    }

    // สร้าง salt และ hash ของรหัสผ่าน
    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = deriveHash(trimmedPassword, salt);

    // สร้าง query สำหรับเพิ่มผู้ใช้ใหม่
    const insertQuery = `
      INSERT INTO users (
        email,
        password_hash,
        password_salt,
        full_name,
        phone_number,
        gender,
        birthdate,
        role,
        order_type,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'user', $8, NOW())
      RETURNING
        user_id,
        email,
        full_name,
        phone_number,
        gender,
        birthdate,
        created_at,
        updated_at,
        role,
        order_type
    `;

    // เตรียมข้อมูลก่อนบันทึก
    // normalizedFullName และ normalizedPhone ถูกประกาศไว้แล้วด้านบน
    const normalizedGender = sanitizeOptionalString(gender);
    const parsedBirthdate = parseOptionalBirthdate(birthdate);

    // ตรวจว่ารูปแบบวันเกิดถูกต้องไหม
    const birthdateProvided =
      birthdate !== undefined &&
      birthdate !== null &&
      !(typeof birthdate === "string" && birthdate.trim().length === 0);

    if (birthdateProvided && !parsedBirthdate) {
      return res.status(400).json({ message: "รูปแบบวันเกิดไม่ถูกต้อง" });
    }

    // เพิ่มข้อมูลลงฐานข้อมูล
    const result = await database.query(insertQuery, [
      normalizedEmail,
      passwordHash,
      salt,
      normalizedFullName,
      normalizedPhone,
      normalizedGender,
      parsedBirthdate,
      order_type || 'pickup', // Default to 'pickup'
    ]);

    const user = result.rows[0];

    // Audit Log
    const details = `New user registered with email '${user.email}' (ID: ${user.user_id})`;
    await auditLogService.logAction(
      user.user_id,
      user.email,
      "USER_REGISTER",
      details,
      req.ip,
    );

    // ส่งข้อมูลผู้ใช้กลับ (ไม่รวมรหัสผ่าน)
    return res.status(201).json({
      userId: user.user_id,
      email: user.email,
      fullName: user.full_name,
      phoneNumber: user.phone_number,
      gender: user.gender,
      birthdate: user.birthdate,
      createdAt: user.created_at,
      updatedAt: user.updated_at,
    });
  } catch (error) {
    console.error("เกิดข้อผิดพลาดขณะสมัครสมาชิก:", error);
    return res.status(500).json({ message: "ไม่สามารถสมัครสมาชิกได้" });
  }
}

// ✅ ฟังก์ชันเข้าสู่ระบบ (Login)
export async function login(req, res) {
  console.log('=== LOGIN REQUEST ===');
  console.log('Request body:', req.body);
  
  const { email, password } = req.body ?? {};

  if (typeof email !== "string" || typeof password !== "string") {
    return res.status(400).json({ message: "กรุณากรอกอีเมลและรหัสผ่าน" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const trimmedPassword = password.trim();

  if (normalizedEmail.length === 0 || trimmedPassword.length === 0) {
    return res
      .status(400)
      .json({ message: "อีเมลหรือรหัสผ่านต้องไม่เว้นว่าง" });
  }

  try {
    // ค้นหาผู้ใช้จากอีเมล
    const query = `
      SELECT
        user_id,
        email,
        password_hash,
        password_salt,
        full_name,
        phone_number,
        gender,
        birthdate,
        created_at,
        updated_at,
        role
      FROM users
      WHERE email = $1
    `;

    const result = await database.query(query, [normalizedEmail]);

    if (result.rowCount === 0) {
      return res.status(401).json({ message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
    }

    const user = result.rows[0];

    // ตรวจว่ามีข้อมูล hash และ salt ไหม
    if (!user.password_hash || !user.password_salt) {
      console.error(
        "พบผู้ใช้ที่ไม่มีข้อมูลรหัสผ่านในระบบ user_id:",
        user.user_id,
      );
      return res
        .status(500)
        .json({ message: "ข้อมูลรหัสผ่านของผู้ใช้ไม่ถูกต้อง" });
    }

    // คำนวณ hash จากรหัสผ่านที่กรอก
    const calculatedHash = deriveHash(trimmedPassword, user.password_salt);

    // ตรวจสอบความถูกต้องของรหัสผ่าน
    if (!timingSafeEquals(user.password_hash, calculatedHash)) {
      // Audit Log for failed login
      const details = `Failed login attempt for email '${normalizedEmail}'`;
      await auditLogService.logAction(
        user.user_id,
        normalizedEmail,
        "LOGIN_FAILURE",
        details,
        req.ip,
      );
      return res.status(401).json({ message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
    }

    // ✅ เข้าสู่ระบบสำเร็จ
    // Audit Log for successful login
    const details = `User '${user.email}' logged in successfully.`;
    await auditLogService.logAction(
      user.user_id,
      user.email,
      "LOGIN_SUCCESS",
      details,
      req.ip,
    );

    // Get user details from database
    const userQuery = `
      SELECT user_id, email, full_name, role 
      FROM users 
      WHERE user_id = $1
    `;
    const userResult = await database.query(userQuery, [user.user_id]);
    const userData = userResult.rows[0];

    // Debug log user data from database
    console.log('User from database:', {
      user_id: userData.user_id,
      email: userData.email,
      full_name: userData.full_name,
      role: userData.role
    });

    // Include user details in the JWT payload (excluding role for security)
    const payload = { 
      userId: userData.user_id, 
      full_name: userData.full_name || `User ${userData.user_id}`,
      email: userData.email
    };
    
    console.log('JWT Payload:', payload); // Debug log
    const token = jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: "1d",
    });

    return res.status(200).json({
      message: "Login successful",
      token: token,
    });
  } catch (error) {
    console.error("เกิดข้อผิดพลาดขณะเข้าสู่ระบบ:", error);
    return res.status(500).json({ message: "ไม่สามารถเข้าสู่ระบบได้" });
  }
}

// ✅ ฟังก์ชันเปลี่ยนรหัสผ่าน (Change Password)
export async function changePassword(req, res) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const token = authHeader.split(" ")[1];
  const { oldPassword, newPassword } = req.body ?? {};

  if (typeof oldPassword !== "string" || typeof newPassword !== "string") {
    return res
      .status(400)
      .json({ message: "กรุณากรอกรหัสผ่านเก่าและรหัสผ่านใหม่" });
  }

  const trimmedOldPassword = oldPassword.trim();
  const trimmedNewPassword = newPassword.trim();

  if (trimmedOldPassword.length === 0 || trimmedNewPassword.length === 0) {
    return res.status(400).json({ message: "รหัสผ่านต้องไม่เว้นว่าง" });
  }

  if (trimmedNewPassword.length < 8) {
    return res
      .status(400)
      .json({ message: "รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 8 ตัวอักษร" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded.userId;

    // ค้นหาผู้ใช้จาก user_id
    const userResult = await database.query(
      "SELECT password_hash, password_salt FROM users WHERE user_id = $1",
      [userId],
    );

    if (userResult.rowCount === 0) {
      return res.status(404).json({ message: "ไม่พบผู้ใช้" });
    }

    const user = userResult.rows[0];

    if (!user.password_hash || !user.password_salt) {
      return res
        .status(500)
        .json({ message: "ข้อมูลรหัสผ่านของผู้ใช้ไม่ถูกต้อง" });
    }

    // ตรวจสอบรหัสผ่านเก่า
    const calculatedOldHash = deriveHash(
      trimmedOldPassword,
      user.password_salt,
    );
    if (!timingSafeEquals(user.password_hash, calculatedOldHash)) {
      return res.status(401).json({ message: "รหัสผ่านเก่าไม่ถูกต้อง" });
    }

    // สร้าง salt และ hash ใหม่สำหรับรหัสผ่านใหม่
    const newSalt = crypto.randomBytes(16).toString("hex");
    const newPasswordHash = deriveHash(trimmedNewPassword, newSalt);

    // อัปเดตรหัสผ่านในฐานข้อมูล
    await database.query(
      "UPDATE users SET password_hash = $1, password_salt = $2, updated_at = NOW() WHERE user_id = $3",
      [newPasswordHash, newSalt, userId],
    );

    // Audit Log
    const details = `User (ID: ${userId}) changed their password.`;
    await auditLogService.logAction(
      userId,
      null,
      "CHANGE_PASSWORD",
      details,
      req.ip,
    );

    return res.status(200).json({ message: "เปลี่ยนรหัสผ่านสำเร็จ" });
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({ message: "Invalid or expired token" });
    }
    console.error("เกิดข้อผิดพลาดขณะเปลี่ยนรหัสผ่าน:", error);
    return res.status(500).json({ message: "ไม่สามารถเปลี่ยนรหัสผ่านได้" });
  }
}
