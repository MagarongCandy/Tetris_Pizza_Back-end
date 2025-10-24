import db from '../config/db.js';
import { authorize } from '../middleware/auth.js';

// Get all options with optional category filter
export const getAllOptions = async (req, res) => {
  try {
    const { category_id } = req.query;
    let query = `
      SELECT 
        o.option_id,
        o.category_id,
        c.name as category_name,
        o.option_type,
        o.option_name,
        o.additional_price,
        o.is_available,
        o.created_at,
        o.updated_at
      FROM options o
      LEFT JOIN categories c ON o.category_id = c.category_id
    `;
    
    const queryParams = [];
    
    if (category_id) {
      query += ' WHERE o.category_id = $1';
      queryParams.push(category_id);
    }
    
    query += ' ORDER BY o.option_type, o.option_name';
    
    const result = await db.query(query, queryParams);
    res.status(200).json(result.rows);
  } catch (error) {
    console.error('Error getting options:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Create a new option
export const createOption = async (req, res) => {
  const client = await db.getConnection();
  try {
    await client.query('BEGIN');
    
    const { 
      category_id, 
      option_type, 
      option_name, 
      additional_price, 
      is_available = true 
    } = req.body;

    // Validate required fields
    if (!category_id || !option_type || !option_name || additional_price === undefined) {
      return res.status(400).json({ 
        error: 'category_id, option_type, option_name, and additional_price are required' 
      });
    }

    // Check if category exists
    const categoryCheck = await client.query(
      'SELECT category_id FROM categories WHERE category_id = $1',
      [category_id]
    );
    
    if (categoryCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Category not found' });
    }

    const query = `
      INSERT INTO options 
        (category_id, option_type, option_name, additional_price, is_available)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;
    
    const values = [
      category_id,
      option_type,
      option_name,
      additional_price,
      is_available
    ];

    const result = await client.query(query, values);
    await client.query('COMMIT');
    
    // Get the newly created option with category details
    const newOption = await client.query(
      `SELECT o.*, c.name as category_name 
       FROM options o
       LEFT JOIN categories c ON o.category_id = c.category_id
       WHERE o.option_id = $1`,
      [result.rows[0].option_id]
    );
    
    res.status(201).json(newOption.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating option:', error);
    
    // Handle duplicate key violation
    if (error.code === '23505') {
      return res.status(409).json({ 
        error: 'An option with this name already exists for this category' 
      });
    }
    
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
};

// Update an option
export const updateOption = async (req, res) => {
  const client = await db.getConnection();
  try {
    await client.query('BEGIN');
    
    const { id } = req.params;
    const { 
      category_id,
      option_type, 
      option_name, 
      additional_price, 
      is_available 
    } = req.body;

    // Check if the option exists
    const optionCheck = await client.query(
      'SELECT * FROM options WHERE option_id = $1',
      [id]
    );
    
    if (optionCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Option not found' });
    }

    // Check if category exists if being updated
    if (category_id !== undefined) {
      const categoryCheck = await client.query(
        'SELECT category_id FROM categories WHERE category_id = $1',
        [category_id]
      );
      
      if (categoryCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Category not found' });
      }
    }

    // Build the update query dynamically based on provided fields
    const updateFields = [];
    const values = [];
    let paramIndex = 1;

    if (category_id !== undefined) {
      updateFields.push(`category_id = $${paramIndex++}`);
      values.push(category_id);
    }
    
    if (option_type !== undefined) {
      updateFields.push(`option_type = $${paramIndex++}`);
      values.push(option_type);
    }
    
    if (option_name !== undefined) {
      updateFields.push(`option_name = $${paramIndex++}`);
      values.push(option_name);
    }
    
    if (additional_price !== undefined) {
      updateFields.push(`additional_price = $${paramIndex++}`);
      values.push(additional_price);
    }
    
    if (is_available !== undefined) {
      updateFields.push(`is_available = $${paramIndex++}`);
      values.push(is_available);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    // Add updated_at timestamp
    updateFields.push(`updated_at = NOW()`);

    const query = `
      UPDATE options
      SET ${updateFields.join(', ')}
      WHERE option_id = $${paramIndex}
      RETURNING *
    `;
    
    values.push(id);
    
    const result = await client.query(query, values);
    
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Option not found' });
    }

    // Get the updated option with category details
    const updatedOption = await client.query(
      `SELECT o.*, c.name as category_name 
       FROM options o
       LEFT JOIN categories c ON o.category_id = c.category_id
       WHERE o.option_id = $1`,
      [id]
    );

    await client.query('COMMIT');
    res.status(200).json(updatedOption.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error updating option:', error);
    
    // Handle duplicate key violation
    if (error.code === '23505') {
      return res.status(409).json({ 
        error: 'An option with this name already exists for this category' 
      });
    }
    
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
};

// Delete an option
export const deleteOption = async (req, res) => {
  const client = await db.getConnection();
  try {
    await client.query('BEGIN');
    
    const { id } = req.params;
    
    // First, check if the option exists and get its details for the response
    const checkQuery = `
      SELECT o.*, c.name as category_name 
      FROM options o
      LEFT JOIN categories c ON o.category_id = c.category_id
      WHERE o.option_id = $1
    `;
    
    const checkResult = await client.query(checkQuery, [id]);
    
    if (checkResult.rowCount === 0) {
      return res.status(404).json({ error: 'Option not found' });
    }
    
    // Delete the option
    const deleteQuery = 'DELETE FROM options WHERE option_id = $1';
    await client.query(deleteQuery, [id]);
    
    await client.query('COMMIT');
    res.status(200).json({ 
      message: 'Option deleted successfully',
      deletedOption: checkResult.rows[0]
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error deleting option:', error);
    
    // Handle foreign key constraint violation
    if (error.code === '23503') { // Foreign key violation
      return res.status(400).json({ 
        error: 'Cannot delete this option as it is being used in existing orders or cart items' 
      });
    }
    
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
};
