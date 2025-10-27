import pool from "../services/database.js";

// Get all users with pagination
export const getAllUsers = async (req, res) => {
  // 1. Parse page and limit from query, with default values
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;

  // 2. Calculate the offset for the database query
  const offset = (page - 1) * limit;

  try {
    // 3. Get the total count of users for pagination metadata
    const totalResult = await pool.query("SELECT COUNT(*) FROM users");
    const total = parseInt(totalResult.rows[0].count, 10);

    // 4. Get the users for the current page
    // IMPORTANT: Exclude password_hash and password_salt for security
    const usersResult = await pool.query(
      `SELECT
        user_id as "userId",
        email,
        full_name as "fullName",
        phone_number as "phoneNumber",
        gender,
        birthdate,
        role,
        coins,
        created_at as "createdAt",
        updated_at as "updatedAt"
      FROM users
      ORDER BY created_at DESC
      LIMIT $1 OFFSET $2`,
      [limit, offset],
    );

    const users = usersResult.rows;

    // 5. Calculate total pages
    const pages = Math.ceil(total / limit);

    // 6. Send the response with users and pagination info
    res.status(200).json({
      users,
      pagination: {
        total,
        page,
        limit,
        pages,
      },
    });
  } catch (error) {
    console.error("Error fetching users:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// Update user role and coins by user_id (Admin only)
export const updateUserRoleAndCoins = async (req, res) => {
  const { userId } = req.params;
  const { role, coins } = req.body;

  try {
    const result = await pool.query(
      `UPDATE users
       SET
         role = COALESCE($1, role),
         coins = COALESCE($2, coins),
         updated_at = NOW()
       WHERE user_id = $3
       RETURNING
         user_id as "userId",
         email,
         full_name as "fullName",
         phone_number as "phoneNumber",
         gender,
         birthdate,
         role,
         coins,
         created_at as "createdAt",
         updated_at as "updatedAt"`,
      [role, coins, userId],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    res.status(200).json({
      message: "User updated successfully",
      user: result.rows[0],
    });
  } catch (error) {
    console.error("Error updating user:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// Delete a user by user_id (Admin only)
// Add balance to a user's account (Admin only)
export const addBalance = async (req, res) => {
  const { userId } = req.params;
  const { amount } = req.body;

  // Validate that amount is a positive number
  if (typeof amount !== 'number' || amount <= 0) {
    return res.status(400).json({ message: 'Please provide a valid positive amount to add.' });
  }

  try {
    const result = await pool.query(
      `UPDATE users
       SET
         coins = coins + $1,
         updated_at = NOW()
       WHERE user_id = $2
       RETURNING
         user_id as "userId",
         email,
         full_name as "fullName",
         role,
         coins`, 
      [amount, userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.status(200).json({
      message: `Successfully added ${amount} coins.`,
      user: result.rows[0],
    });
  } catch (error) {
    console.error("Error adding balance to user:", error);
    res.status(500).json({ message: 'Internal Server Error' });
  }
};

export const deleteUser = async (req, res) => {
  const { userId } = req.params;

  try {
    const result = await pool.query(
      `DELETE FROM users
       WHERE user_id = $1
       RETURNING user_id AS "userId", email`,
      [userId],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    res.status(200).json({
      message: "User deleted successfully",
      deletedUser: result.rows[0],
    });
  } catch (error) {
    console.error("Error deleting user:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};
