import database from "../services/database.js";
import auditLogService from "../services/auditLogService.js";

// ดึงข้อมูลโปรโมชันทั้งหมด
export async function getAllPromotions(req, res) {
  console.log("GET /promotions ถูกเรียก!");
  try {
    const { active } = req.query;
    let whereClause = '';
    
    if (active === 'true') {
      whereClause = 'WHERE start_date <= NOW() AND expiry_date >= NOW()';
    }
    
    const query = `
            SELECT
                promotion_id,
                coupon_code,
                description,
                discount_type,
                discount_value,
                min_purchase,
                start_date,
                expiry_date,
                image_url,
                CASE 
                  WHEN start_date <= NOW() AND expiry_date >= NOW() THEN true
                  ELSE false
                END as is_active
            FROM
                promotions
            ${whereClause}
            ORDER BY start_date DESC;
        `;
    const result = await database.query(query);
    return res.status(200).json(result.rows);
  } catch (error) {
    console.error("ข้อผิดพลาดฐานข้อมูล:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการดึงข้อมูลโปรโมชัน" });
  }
}

// ดึงข้อมูลโปรโมชันตาม promotion_id
export async function getPromotionById(req, res) {
  const { id } = req.params;
  console.log(`GET /promotions/${id} ถูกเรียก!`);
  try {
    const query = `
            SELECT
                promotion_id,
                coupon_code,
                description,
                discount_type,
                discount_value,
                min_purchase,
                start_date,
                expiry_date
            FROM
                promotions
            WHERE
                promotion_id = $1
                AND start_date <= NOW()
                AND expiry_date >= NOW();
        `;
    const result = await database.query(query, [id]);
    if (result.rows.length === 0) {
      return res
        .status(404)
        .json({ message: "ไม่พบโปรโมชันสำหรับ ID นี้หรือโปรโมชันหมดอายุ" });
    }
    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error("ข้อผิดพลาดฐานข้อมูล:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการดึงข้อมูลโปรโมชัน" });
  }
}

// เพิ่มโปรโมชันใหม่
export async function postPromotion(req, res) {
  console.log("POST /promotions ถูกเรียก!");
  console.log("req.body:", req.body); // Debug
  if (!req.body) {
    return res.status(400).json({ message: "ไม่พบข้อมูลใน body ของคำขอ" });
  }

  const {
    coupon_code,
    description,
    discount_type,
    discount_value,
    min_purchase,
    start_date,
    expiry_date,
    image_url,
  } = req.body;

  if (
    !coupon_code ||
    !discount_type ||
    discount_value === undefined ||
    !min_purchase ||
    !start_date ||
    !expiry_date
  ) {
    return res
      .status(400)
      .json({
        message:
          "กรุณาระบุ coupon_code, discount_type, discount_value, min_purchase, start_date, และ expiry_date",
      });
  }

  // ตรวจสอบว่า start_date ไม่เกิน expiry_date
  if (new Date(start_date) > new Date(expiry_date)) {
    return res
      .status(400)
      .json({ message: "start_date ต้องไม่เกิน expiry_date" });
  }

  try {
    const checkQuery = `
            SELECT * FROM promotions
            WHERE coupon_code = $1
        `;
    const existingPromotion = await database.query(checkQuery, [coupon_code]);
    if (existingPromotion.rows.length > 0) {
      return res.status(409).json({ message: "รหัสคูปองนี้มีอยู่แล้ว" });
    }

    const insertQuery = `
            INSERT INTO promotions (coupon_code, description, discount_type, discount_value, min_purchase, start_date, expiry_date, image_url)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING *;
        `;
    const values = [
      coupon_code,
      description || null,
      discount_type,
      discount_value,
      min_purchase,
      start_date,
      expiry_date,
      image_url || null,
    ];
    const result = await database.query(insertQuery, values);
    const newPromotion = result.rows[0];
    
    // Audit Log
    const { user_id, full_name } = req.user || {};
    if (user_id) {
      const details = `User created new promotion '${newPromotion.coupon_code}' (ID: ${newPromotion.promotion_id})`;
      await auditLogService.logAction(
        user_id,
        full_name || 'System',
        "CREATE_PROMOTION",
        details,
        req.ip
      );
    }
    
    return res
      .status(201)
      .json({ message: "เพิ่มโปรโมชันสำเร็จ", data: newPromotion });
  } catch (error) {
    console.error("ข้อผิดพลาดฐานข้อมูล:", error);
    return res
      .status(500)
      .json({
        message: "เกิดข้อผิดพลาดในการเพิ่มโปรโมชัน",
        error_detail: error.message,
      });
  }
}

// อัปเดตโปรโมชัน
export async function putPromotion(req, res) {
  console.log("PUT /promotions/:id ถูกเรียก!");
  console.log("req.body:", req.body); // Debug
  const { id } = req.params;
  if (!req.body) {
    return res.status(400).json({ message: "ไม่พบข้อมูลใน body ของคำขอ" });
  }

  const {
    coupon_code,
    description,
    discount_type,
    discount_value,
    min_purchase,
    start_date,
    expiry_date,
    image_url,
  } = req.body;

  if (
    !coupon_code ||
    !discount_type ||
    discount_value === undefined ||
    !min_purchase ||
    !start_date ||
    !expiry_date
  ) {
    return res
      .status(400)
      .json({
        message:
          "กรุณาระบุ coupon_code, discount_type, discount_value, min_purchase, start_date, และ expiry_date",
      });
  }

  // ตรวจสอบว่า start_date ไม่เกิน expiry_date
  if (new Date(start_date) > new Date(expiry_date)) {
    return res
      .status(400)
      .json({ message: "start_date ต้องไม่เกิน expiry_date" });
  }

  try {
    // First get the current promotion data for logging
    const getCurrentQuery = 'SELECT * FROM promotions WHERE promotion_id = $1';
    const currentPromotion = await database.query(getCurrentQuery, [id]);
    
    if (currentPromotion.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบโปรโมชันที่ต้องการแก้ไข" });
    }
    
    console.log('Current promotion data:', JSON.stringify(currentPromotion.rows[0], null, 2));
    console.log('Updating with data:', { coupon_code, description, discount_type, discount_value, min_purchase, start_date, expiry_date, image_url });

    const query = `
            UPDATE promotions
            SET
                coupon_code = $1,
                description = $2,
                discount_type = $3,
                discount_value = $4,
                min_purchase = $5,
                start_date = $6,
                expiry_date = $7,
                image_url = $8
            WHERE
                promotion_id = $9
            RETURNING *;
        `;
    const values = [
      coupon_code,
      description || null,
      discount_type,
      discount_value,
      min_purchase,
      start_date,
      expiry_date,
      image_url || null,
      id,
    ];
    const result = await database.query(query, values);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบโปรโมชันที่ต้องการแก้ไข" });
    }
    
    const updatedPromotion = result.rows[0];
    
    console.log('Updated promotion data:', JSON.stringify(updatedPromotion, null, 2));
    console.log('Request user info:', { user: req.user, user_id: req.user?.user_id, full_name: req.user?.full_name });
    
    // Audit Log
    const { user_id, full_name } = req.user || {};
    if (user_id) {
      const changes = [];
      const current = currentPromotion.rows[0];
      const updated = updatedPromotion;
      
      // Compare all relevant fields
      if (current.coupon_code !== updated.coupon_code) {
        changes.push(`code from '${current.coupon_code}' to '${updated.coupon_code}'`);
      }
      if (current.description !== updated.description) {
        changes.push('description updated');
      }
      if (current.discount_type !== updated.discount_type) {
        changes.push(`discount type from '${current.discount_type}' to '${updated.discount_type}'`);
      }
      if (current.discount_value.toString() !== updated.discount_value.toString()) {
        changes.push(`discount from ${current.discount_value} to ${updated.discount_value}`);
      }
      if (current.min_purchase.toString() !== updated.min_purchase.toString()) {
        changes.push(`min purchase from ${current.min_purchase} to ${updated.min_purchase}`);
      }
      if (new Date(current.start_date).getTime() !== new Date(updated.start_date).getTime()) {
        changes.push('start date updated');
      }
      if (new Date(current.expiry_date).getTime() !== new Date(updated.expiry_date).getTime()) {
        changes.push(`expiry date from ${current.expiry_date} to ${updated.expiry_date}`);
      }
      if (current.image_url !== updated.image_url) {
        changes.push('image updated');
      }
      
      // Only log if there are actual changes
      if (changes.length > 0) {
        const details = `User updated promotion '${updated.coupon_code}' (ID: ${id}): ${changes.join(', ')}`;
        
        console.log('Logging promotion update:', { 
          userId: user_id, 
          actionType: 'UPDATE_PROMOTION', 
          details 
        });
        
        await auditLogService.logAction(
          user_id,
          full_name || 'System',
          'UPDATE_PROMOTION',
          details,
          req.ip
        );
      } else {
        console.log('No changes detected in promotion update, skipping audit log');
      }
    }
    
    return res
      .status(200)
      .json({ message: "อัปเดตโปรโมชันสำเร็จ", data: updatedPromotion });
  } catch (error) {
    console.error("ข้อผิดพลาดฐานข้อมูล:", error);
    return res
      .status(500)
      .json({
        message: "เกิดข้อผิดพลาดในการอัปเดตโปรโมชัน",
        error_detail: error.message,
      });
  }
}

// ลบโปรโมชัน
export async function deletePromotion(req, res) {
  console.log(`DELETE /promotions/${req.params.id} ถูกเรียก!`);
  const { id } = req.params;

  try {
    // ตรวจสอบก่อนว่ามีโปรโมชันนี้อยู่หรือไม่
    const checkQuery = `
            SELECT * FROM promotions 
            WHERE promotion_id = $1;
        `;
    const checkResult = await database.query(checkQuery, [id]);

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบโปรโมชันที่ต้องการลบ" });
    }

    const promotionToDelete = checkResult.rows[0];

    // ลบโปรโมชัน
    const deleteQuery = `
            DELETE FROM promotions 
            WHERE promotion_id = $1
            RETURNING *;
        `;
    const result = await database.query(deleteQuery, [id]);
    const deletedPromotion = result.rows[0];

    // Audit Log
    const { user_id, full_name } = req.user || {};
    if (user_id) {
      const details = `User deleted promotion '${deletedPromotion.coupon_code}' (ID: ${id})`;
      await auditLogService.logAction(
        user_id,
        full_name || 'System',
        "DELETE_PROMOTION",
        details,
        req.ip
      );
    }

    return res.status(200).json({
      success: true,
      message: "ลบโปรโมชันสำเร็จ",
      data: deletedPromotion,
    });
  } catch (error) {
    console.error("ข้อผิดพลาดฐานข้อมูล:", error);
    return res
      .status(500)
      .json({
        message: "เกิดข้อผิดพลาดในการลบโปรโมชัน",
        error_detail: error.message,
      });
  }
}
