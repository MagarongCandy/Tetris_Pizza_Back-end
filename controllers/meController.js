import pool from "../services/database.js";

const getMe = async (req, res) => {
  // The `authorize` middleware has already verified the token and attached `req.user`.
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({ message: "Unauthorized: User not found in request" });
  }

  try {
    // We still query to get the most up-to-date data, including fields not in req.user (like coins).
    const { rows } = await pool.query(
      'SELECT user_id as "userId", full_name AS "fullName", email, phone_number AS "phoneNumber", coins AS "balance", role, order_type AS "orderType", profile_url as "profileUrl" FROM users WHERE user_id = $1',
      [userId],
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "User not found in database" });
    }

    // Send the complete, up-to-date user profile.
    res.status(200).json(rows[0]);

  } catch (error) {
    console.error("Error fetching user profile:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// Update user profile
const updateUser = async (req, res) => {
  const userId = req.user?.userId;
  
  // 1. ข้อมูล Text จะมาจาก req.body (ที่ Multer แยกมาให้)
  // (นำ profileUrl ออกจาก req.body เพราะเราจะรับจาก req.file แทน)
  const { fullName, phoneNumber, orderType, email } = req.body; 

  if (!userId) {
    return res.status(401).json({ message: "Unauthorized: User not found in request" });
  }

  try {
    // 2. ปรับ Validation: ต้องมีข้อมูล text หรือ "ไฟล์ใหม่"
    if (!fullName && !phoneNumber && !orderType && !email && !req.file) { // <-- เพิ่ม !req.file
      return res.status(400).json({
        message: "กรุณาระบุข้อมูลที่ต้องการอัปเดต",
      });
    }

    // Check if email already exists (if being updated)
    if (email) {
      const existingEmail = await pool.query(
        "SELECT user_id FROM users WHERE email = $1 AND user_id != $2",
        [email, userId],
      );

      if (existingEmail.rows.length > 0) {
        return res
          .status(409)
          .json({ message: "อีเมลนี้มีการใช้งานแล้ว" });
      }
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

    if (email) {
      updateFields.push(`email = $${paramIndex++}`);
      queryParams.push(email.trim());
    }

    if (orderType) {
      updateFields.push(`order_type = $${paramIndex++}`);
      queryParams.push(orderType);
    }

    if (phoneNumber) {
      updateFields.push(`phone_number = $${paramIndex++}`);
      queryParams.push(phoneNumber.trim());
    }

    // --- 3. นี่คือส่วนที่แก้ไขหลัก ---
    // เปลี่ยนจาก 'if (profileUrl)' เป็น 'if (req.file)'
    if (req.file) {
      // req.file คือข้อมูลไฟล์ที่ Multer จัดการให้
      // สร้าง URL path ที่ถูกต้อง (ที่เราตั้งค่าใน app.js)
      const newProfileUrl = `/uploads/${req.file.filename}`;
      
      updateFields.push(`profile_url = $${paramIndex++}`);
      queryParams.push(newProfileUrl); // ใช้ URL ใหม่ที่สร้าง
    }
    // ---------------------------------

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
        profile_url as "profileUrl",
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
    // 4. ส่ง Error ที่แท้จริงกลับไป (เผื่อ Error มาจาก Multer)
    res.status(500).json({ message: error.message || "เกิดข้อผิดพลาดในการอัปเดตข้อมูลผู้ใช้" });
  }
};

const addTestBalance = async (req, res) => {
  const userId = req.user?.userId;
  const { amount } = req.body;

  if (!userId) {
    return res.status(401).json({ message: "กรุณาเข้าสู่ระบบ" });
  }

  if (typeof amount !== 'number' || amount <= 0) {
    return res.status(400).json({ message: 'กรุณาใส่ตัวเลขให้ถูกต้อง' });
  }

  // Optional: Add a limit for safety in a test environment
  if (amount > 1000) { // Example limit
    return res.status(400).json({ message: 'ไม่สามารถใส่จำนวนเงินมากกว่า 1,000 บาทได้' });
  }

  try {
    const result = await pool.query(
      `UPDATE users
       SET coins = coins + $1, updated_at = NOW()
       WHERE user_id = $2
       RETURNING user_id as "userId", email, full_name as "fullName", coins`, 
      [amount, userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.status(200).json({
      message: `Successfully added ${amount} test coins.`,
      user: result.rows[0],
    });
  } catch (error) {
    console.error("Error adding test balance:", error);
    res.status(500).json({ message: 'Internal Server Error' });
  }
};

export { getMe, updateUser, addTestBalance };