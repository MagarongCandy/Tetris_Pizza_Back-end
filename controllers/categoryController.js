import database from "../services/database.js";
import auditLogService from "../services/auditLogService.js";

export async function getAllCategories(req, res) {
  console.log(`GET /categories is Requested!!`);
  try {
    const query = `
            SELECT
                category_id,
                name,
                image_url,
                position,
                is_active
            FROM
                categories
            ORDER BY position, name;
        `;

    const result = await database.query(query);
    return res.status(200).json(result.rows);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการดึงข้อมูลหมวดหมู่สินค้า" });
  }
}

export async function createCategory(req, res) {
  const { name, image_url } = req.body;

  if (!name) {
    return res.status(400).json({ message: "กรุณาระบุชื่อหมวดหมู่" });
  }

  try {
    const query = `
            INSERT INTO categories (name, image_url)
            VALUES ($1, $2)
            RETURNING *;
        `;

    const result = await database.query(query, [name, image_url || null]);
    const newCategory = result.rows[0];

    // Audit Log
    const { user_id, full_name } = req.user;
    const details = `User created new category '${newCategory.name}' (ID: ${newCategory.category_id})`;
    await auditLogService.logAction(
      user_id,
      full_name,
      "CREATE_CATEGORY",
      details,
      req.ip,
    );

    return res.status(201).json(newCategory);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการสร้างหมวดหมู่ใหม่" });
  }
}

export async function updateCategory(req, res) {
  const { id } = req.params;
  const { name, image_url, is_active } = req.body;

  if (name === undefined) {
    return res.status(400).json({ message: "กรุณาระบุชื่อหมวดหมู่" });
  }

  try {
    // Build dynamic query based on provided fields
    const updates = [];
    const values = [];
    let paramIndex = 1;

    if (name !== undefined) {
      updates.push(`name = $${paramIndex++}`);
      values.push(name);
    }

    if (image_url !== undefined) {
      updates.push(`image_url = $${paramIndex++}`);
      values.push(image_url);
    }

    if (is_active !== undefined) {
      updates.push(`is_active = $${paramIndex++}`);
      values.push(is_active);
    }

    if (updates.length === 0) {
      return res.status(400).json({ message: "ไม่มีข้อมูลที่จะอัปเดต" });
    }

    // Add updated_at and WHERE condition
    updates.push(`updated_at = NOW()`);
    values.push(id);

    const query = `
            UPDATE categories
            SET ${updates.join(", ")}
            WHERE category_id = $${paramIndex}
            RETURNING *;
        `;

    const result = await database.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบหมวดหมู่ที่ต้องการแก้ไข" });
    }

    const updatedCategory = result.rows[0];

    // Audit Log
    const { user_id, full_name } = req.user;
    const details = `User updated category '${updatedCategory.name}' (ID: ${updatedCategory.category_id})`;
    await auditLogService.logAction(
      user_id,
      full_name,
      "UPDATE_CATEGORY",
      details,
      req.ip,
    );

    return res.status(200).json(updatedCategory);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการอัปเดตหมวดหมู่" });
  }
}

export async function reorderCategories(req, res) {
  const { orderedIds } = req.body;

  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    return res.status(400).json({
      success: false,
      message: "กรุณาระบุรายการ ID หมวดหมู่ที่ต้องการจัดเรียง",
    });
  }

  const client = await database.connect();

  try {
    await client.query("BEGIN");

    // Update positions based on the order of IDs in the array
    for (let i = 0; i < orderedIds.length; i++) {
      const categoryId = orderedIds[i];
      await client.query(
        "UPDATE categories SET position = $1 WHERE category_id = $2",
        [i + 1, categoryId], // Position starts from 1
      );
    }

    await client.query("COMMIT");

    // Audit Log
    const { user_id, username } = req.user;
    const details = `User reordered categories. New order: [${orderedIds.join(", ")}]`;
    await auditLogService.logAction(
      user_id,
      username,
      "REORDER_CATEGORIES",
      details,
      req.ip,
    );

    return res.status(200).json({
      success: true,
      message: "จัดเรียงลำดับหมวดหมู่เรียบร้อยแล้ว",
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error reordering categories:", error);
    return res.status(500).json({
      success: false,
      message: "เกิดข้อผิดพลาดในการจัดเรียงลำดับหมวดหมู่",
    });
  } finally {
    client.release();
  }
}

export async function deleteCategory(req, res) {
  const { id } = req.params;

  try {
    // First check if there are products in this category
    const checkQuery = `
            SELECT COUNT(*) as product_count
            FROM products
            WHERE category_id = $1 AND is_available = TRUE;
        `;

    const checkResult = await database.query(checkQuery, [id]);

    if (parseInt(checkResult.rows[0].product_count) > 0) {
      return res.status(400).json({
        message: "ไม่สามารถลบหมวดหมู่ได้เนื่องจากมีสินค้าในหมวดหมู่นี้อยู่",
      });
    }

    // Hard delete the category
    const deleteQuery = `
            DELETE FROM categories
            WHERE category_id = $1
            RETURNING *;
        `;

    const result = await database.query(deleteQuery, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบหมวดหมู่ที่ต้องการลบ" });
    }

    const deletedCategory = result.rows[0];

    // Audit Log
    const { user_id, full_name } = req.user;
    const details = `User deleted category '${deletedCategory.name}' (ID: ${deletedCategory.category_id})`;
    await auditLogService.logAction(
      user_id,
      full_name,
      "DELETE_CATEGORY",
      details,
      req.ip,
    );

    return res.status(200).json({
      success: true,
      message: "ลบหมวดหมู่เรียบร้อยแล้ว",
    });
  } catch (error) {
    console.error("Database Query Error:", error);
    return res.status(500).json({
      success: false,
      message: "เกิดข้อผิดพลาดในการลบหมวดหมู่",
    });
  }
}
