import database from "../services/database.js";

export async function getAllAddresses(req, res) {
  console.log(`GET /addresses is Requested!!.`);
  try {
    const user_id = req.user?.id;
    if (!user_id) {
      return res
        .status(400)
        .json({ message: "กรุณาระบุข้อมูลให้ครบถ้วน: user_id" });
    }

    const query = `
            SELECT
                a.address_id,
                a.user_id,
                a.address_line1,
                a.city,
                a.province,
                a.postal_code,
                a.is_default,
                a.recipient_name,
                a.phone_number,
                a.address_label,
                a.sub_district
            FROM
                addresses a
            WHERE a.user_id = $1;
        `;

    const result = await database.query(query, [user_id]);
    return res.status(200).json(result.rows);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการดึงข้อมูลที่อยู่." });
  }
}

export async function getAddressById(req, res) {
  const { id } = req.params;
  console.log(`GET /addresses/${id} is Requested!!.`);

  try {
    const query = `
            SELECT
                a.address_id,
                a.user_id,
                a.address_line1,
                a.city,
                a.province,
                a.postal_code,
                a.is_default,
                a.recipient_name,
                a.phone_number,
                a.address_label,
                a.sub_district
            FROM
                addresses a
            WHERE
                a.address_id = $1;
        `;

    const result = await database.query(query, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบที่อยูที่คุณค้นหา" });
    }

    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการดึงข้อมูลที่อยู่." });
  }
}

export const postAddress = async (req, res) => {
  try {
    let user_id = req.user?.id; // Try to get user_id from JWT
    const {
      address_line1,
      sub_district,
      city,
      province,
      postal_code,
      recipient_name,
      phone_number,
      address_label,
      is_default,
      user_id: body_user_id, // Get user_id from request body
    } = req.body;

    // If user_id is not available from JWT, use the one from the request body
    if (!user_id) {
      user_id = body_user_id;
    }

    const missing = [];
    if (!user_id) missing.push("user_id");
    if (!address_line1) missing.push("address_line1");
    if (!city) missing.push("city");
    if (!province) missing.push("province");
    if (!postal_code) missing.push("postal_code");
    if (!recipient_name) missing.push("recipient_name");
    if (!phone_number) missing.push("phone_number");

    if (missing.length > 0) {
      return res
        .status(400)
        .json({ message: `กรุณาระบุข้อมูลให้ครบถ้วน: ${missing.join(", ")}` });
    }

    const result = await database.query(
      `INSERT INTO addresses (
          user_id, address_line1, sub_district, city, province, postal_code,
          recipient_name, phone_number, address_label, is_default
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        RETURNING *`,
      [
        user_id,
        address_line1,
        sub_district,
        city,
        province,
        postal_code,
        recipient_name,
        phone_number,
        address_label,
        is_default,
      ],
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการบันทึกที่อยู่" });
  }
};

export async function putAddress(req, res) {
  const { id } = req.params;
  const {
    user_id,
    address_line1,
    city,
    province,
    postal_code,
    is_default,
    recipient_name,
    phone_number,
    address_label,
    sub_district,
  } = req.body;

  console.log(`PUT /addresses/${id} is Requested!!.`);

  try {
    if (
      user_id === undefined ||
      address_line1 === undefined ||
      city === undefined ||
      province === undefined ||
      postal_code === undefined ||
      is_default === undefined ||
      recipient_name === undefined ||
      phone_number === undefined
    ) {
      return res
        .status(400)
        .json({ message: "กรุณาส่งข้อมูลที่อยู่มาให้ครบถ้วน" });
    }

    // If is_default is true, update other addresses for the same user to set is_default to false
    if (is_default) {
      const updateDefaultQuery = `
                UPDATE addresses
                SET is_default = FALSE
                WHERE user_id = $1 AND is_default = TRUE AND address_id != $2;
            `;
      await database.query(updateDefaultQuery, [user_id, id]);
    }

    const query = `
            UPDATE addresses
            SET
                user_id = $2,
                address_line1 = $3,
                city = $4,
                province = $5,
                postal_code = $6,
                is_default = $7,
                recipient_name = $8,
                phone_number = $9,
                address_label = $10,
                sub_district = $11
            WHERE
                address_id = $1
            RETURNING *;
        `;

    const values = [
      id,
      user_id,
      address_line1,
      city,
      province,
      postal_code,
      is_default,
      recipient_name,
      phone_number,
      address_label || null,
      sub_district || null,
    ];
    const result = await database.query(query, values);

    if (result.rowCount === 0) {
      return res.status(404).json({ message: "ไม่พบที่อยูที่ต้องการอัปเดต" });
    }

    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการอัปเดตข้อมูลที่อยู่." });
  }
}

export async function deleteAddress(req, res) {
  const { id } = req.params;
  console.log(`DELETE /addresses/${id} is Requested!!.`);

  try {
    const query = `
            DELETE FROM addresses
            WHERE address_id = $1
            RETURNING address_id;
        `;

    const result = await database.query(query, [id]);

    if (result.rowCount === 0) {
      return res.status(404).json({ message: "ไม่พบที่อยูที่ต้องการลบ" });
    }

    return res
      .status(200)
      .json({ message: `ที่อยู่ ID: ${id} ถูกลบเรียบร้อยแล้ว` });
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการลบข้อมูลที่อยู่." });
  }
}

export async function getAddressesByUserId(req, res) {
  const { id } = req.params;
  console.log(`GET /addresses by userId: ${id} is Requested!!.`);

  try {
    const query = `
            SELECT
                a.address_id,
                a.user_id,
                a.address_line1,
                a.city,
                a.province,
                a.postal_code,
                a.is_default,
                a.recipient_name,
                a.phone_number,
                a.address_label,
                a.sub_district
            FROM
                addresses a
            WHERE
                a.user_id = $1;
        `;

    const result = await database.query(query, [id]);
    return res.status(200).json(result.rows);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการดึงข้อมูลที่อยู่ตามผู้ใช้." });
  }
}
