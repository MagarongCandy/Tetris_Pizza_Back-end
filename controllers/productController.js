import database from "../services/database.js";
import auditLogService from "../services/auditLogService.js";

export async function getAllProducts(req, res) {
  console.log(`GET /products is Requested!!.`);
  try {
    const query = `
            SELECT
                product_id,
                name,
                description,
                price,
                image_url,
                is_available,
                category_id
            FROM
                products;
        `;

    const result = await database.query(query);

    return res.status(200).json(result.rows);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการดึงข้อมูลสินค้า." });
  }
}

export async function getProductsByCategoryId(req, res) {
  const { category_id } = req.params;

  try {
    const query = `
            SELECT
                p.product_id,
                p.name,
                p.description,
                p.price,
                p.image_url,
                p.is_available,
                c.category_id
            FROM
                products p
            LEFT JOIN
                categories c ON p.category_id = c.category_id
                        WHERE
                            p.category_id = $1
                            AND p.is_available = TRUE
                        ORDER BY p.name;
                    `;
    const result = await database.query(query, [category_id]);

    if (result.rows.length === 0) {
      // Check if category exists
      const categoryCheck = await database.query(
        "SELECT * FROM categories WHERE category_id = $1",
        [category_id],
      );

      if (categoryCheck.rows.length === 0) {
        return res.status(404).json({ message: `ไม่พบหมวดหมู่ที่ระบุ` });
      }

      return res.status(200).json([]); // Return empty array if no products in category
    }

    return res.status(200).json(result.rows);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการดึงข้อมูลสินค้าตามหมวดหมู่" });
  }
}

export async function postProduct(req, res) {
  console.log("POST /products is requested !!! ");
  const { name, description, price, category_id, image_url } = req.body;

  if (!name || !price) {
    return res.status(400).json({ message: "กรุณาระบุชื่อและราคาสินค้า" });
  }

  try {
    let categoryName = null;
    // Check if category exists if provided
    if (category_id) {
      const categoryCheck = await database.query(
        "SELECT name FROM categories WHERE category_id = $1",
        [category_id],
      );

      if (categoryCheck.rows.length === 0) {
        return res.status(400).json({ message: "ไม่พบหมวดหมู่ที่ระบุ" });
      }
      categoryName = categoryCheck.rows[0].name;
    }

    const query = `
            INSERT INTO products (name, description, price, category_id, image_url, category)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *;
        `;

    const values = [
      name,
      description || null,
      price,
      category_id || null,
      image_url || null,
      categoryName,
    ];

    const result = await database.query(query, values);

    // Get the newly created product with category details
    const productWithCategory = await database.query(
      `SELECT p.*, c.name as category_name, c.image_url as category_image
             FROM products p
             LEFT JOIN categories c ON p.category_id = c.category_id
             WHERE p.product_id = $1`,
      [result.rows[0].product_id],
    );

    const newProduct = productWithCategory.rows[0];

    // Audit Log
    const { user_id, username } = req.user; // Assuming these are in the JWT payload
    const details = `User created new product '${newProduct.name}' (ID: ${newProduct.product_id})`;
    await auditLogService.logAction(
      user_id,
      username,
      "CREATE_PRODUCT",
      details,
      req.ip,
    );

    return res.status(201).json(newProduct);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res.status(500).json({ message: "เกิดข้อผิดพลาดในการเพิ่มสินค้า" });
  }
}

export async function putProduct(req, res) {
  const { id } = req.params;
  const { name, description, price, category_id, image_url, is_available } =
    req.body;

  try {
    // Check if product exists
    const checkQuery = "SELECT * FROM products WHERE product_id = $1";
    const checkResult = await database.query(checkQuery, [id]);

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ message: "ไม่พบสินค้าที่ต้องการแก้ไข" });
    }

    let categoryName = null;
    // Check if category exists if provided
    if (category_id) {
      const categoryCheck = await database.query(
        "SELECT name FROM categories WHERE category_id = $1",
        [category_id],
      );

      if (categoryCheck.rows.length === 0) {
        return res.status(400).json({ message: "ไม่พบหมวดหมู่ที่ระบุ" });
      }
      categoryName = categoryCheck.rows[0].name;
    }

    const query = `
            UPDATE products
            SET
                name = COALESCE($1, name),
                description = COALESCE($2, description),
                price = COALESCE($3, price),
                category_id = COALESCE($4, category_id),
                image_url = COALESCE($5, image_url),
                is_available = COALESCE($6, is_available),
                category = COALESCE($7, category)
            WHERE
                product_id = $8
            RETURNING *;
        `;

    const values = [
      name,
      description,
      price,
      category_id,
      image_url,
      is_available,
      categoryName,
      id,
    ];

    const result = await database.query(query, values);

    // Get the updated product with category details
    const productWithCategory = await database.query(
      `SELECT p.*, c.name as category_name, c.image_url as category_image
             FROM products p
             LEFT JOIN categories c ON p.category_id = c.category_id
             WHERE p.product_id = $1`,
      [id],
    );

    const updatedProduct = productWithCategory.rows[0];

    // Audit Log
    const { user_id, username } = req.user;
    const details = `User updated product '${updatedProduct.name}' (ID: ${updatedProduct.product_id})`;
    await auditLogService.logAction(
      user_id,
      username,
      "UPDATE_PRODUCT",
      details,
      req.ip,
    );

    return res.status(200).json(updatedProduct);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res.status(500).json({ message: "เกิดข้อผิดพลาดในการอัปเดตสินค้า" });
  }
}

export async function deleteProduct(req, res) {
  const { id } = req.params;

  console.log(`DELETE /products/${id} is Requested!!.`);

  try {
    const query = `
            DELETE FROM products
            WHERE product_id = $1
            RETURNING *; -- Return the deleted row
        `;

    const result = await database.query(query, [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ message: "ไม่พบสินค้าที่ต้องการลบ" });
    }

    const deletedProduct = result.rows[0];

    // Audit Log
    const { user_id, username } = req.user;
    const details = `User deleted product '${deletedProduct.name}' (ID: ${id})`;
    await auditLogService.logAction(
      user_id,
      username,
      "DELETE_PRODUCT",
      details,
      req.ip,
    );

    return res
      .status(200)
      .json({ message: `สินค้า ID: ${id} ถูกลบเรียบร้อยแล้ว` });
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการลบข้อมูลสินค้า." });
  }
}

export async function getProductsBycategories(req, res) {
  const { categoryName } = req.params;
  console.log(`GET /products by category: ${categoryName} is Requested!!.`);

  try {
    const query = `
            SELECT
                p.product_id,
                p.name,
                p.description,
                p.price,
                p.image_url,
                p.is_available,
                c.category_id,
                c.name as category_name,
                c.image_url as category_image
            FROM
                products p
            LEFT JOIN
                categories c ON p.category_id = c.category_id
                        WHERE
                            c.name ILIKE $1
                            AND p.is_available = TRUE;
                    `;
    const result = await database.query(query, [categoryName]);

    return res.status(200).json(result.rows);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการดึงข้อมูลสินค้าตามหมวดหมู่." });
  }
}

export async function getProductOptionsById(req, res) {
  const { id } = req.params;
  console.log(`GET /products/${id}/options is Requested!!.`);

  try {
    const query = `
            SELECT
                option_id,
                option_type,
                option_name,
                additional_price
            FROM
                product_options
            WHERE
                product_id = $1
                AND is_available = TRUE
            ORDER BY
                option_type, option_name;
        `;

    const result = await database.query(query, [id]);
    
    // Group options by option_type
    const groupedOptions = result.rows.reduce((acc, option) => {
      const { option_type, ...optionData } = option;
      if (!acc[option_type]) {
        acc[option_type] = [];
      }
      acc[option_type].push({
        option_id: option.option_id,
        option_name: option.option_name,
        additional_price: parseFloat(option.additional_price)
      });
      return acc;
    }, {});
    
    return res.status(200).json(groupedOptions);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการดึงข้อมูลตัวเลือกสินค้า." });
  }
}

export async function getAllCategories(req, res) {
  console.log(`GET /products/categories is Requested!!.`);

  try {
    const query = `
            SELECT
                category_id,
                name,
                image_url
            FROM
                categories
            WHERE
                is_active = TRUE
            ORDER BY name ASC;
        `;

    const result = await database.query(query);
    return res.status(200).json(result.rows);
  } catch (error) {
    console.error("Database Query Error:", error);
    return res
      .status(500)
      .json({ message: "เกิดข้อผิดพลาดในการดึงข้อมูลหมวดหมู่สินค้า." });
  }
}
