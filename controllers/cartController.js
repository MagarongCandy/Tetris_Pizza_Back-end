import db from '../config/db.js';

// Get cart for the current user
export const getCart = async (req, res) => {
  try {
    const userId = req.user.user_id;

    // Find or create cart for the user
    const result = await db.query(
      `SELECT * FROM carts WHERE user_id = $1`, 
      [userId]
    );

    let cartData = result.rows[0];

    // If cart doesn't exist, create a new one
    if (!cartData) {
      const newCart = await db.query(
        `INSERT INTO carts (user_id, total_items, total_price) 
         VALUES ($1, 0, 0) 
         RETURNING *`,
        [userId]
      );
      cartData = newCart.rows[0];
    }

    // Get cart items with product details
    const itemsResult = await db.query(
      `SELECT 
        ci.id as cart_item_id, 
        ci.product_id, 
        p.name, 
        p.image_url, 
        ci.quantity, 
        ci.price
       FROM cart_items ci
       JOIN products p ON ci.product_id = p.product_id
       WHERE ci.user_id = $1`,
      [userId]
    );
    
    // Get selected options for each cart item
    const itemsWithOptions = await Promise.all(itemsResult.rows.map(async (item) => {
      const optionsResult = await db.query(
        `SELECT 
          o.option_id,
          o.option_type,
          o.option_name,
          o.additional_price
         FROM cart_item_selected_options ciso
         JOIN options o ON ciso.option_id = o.option_id
         WHERE ciso.cart_item_id = $1`,
        [item.cart_item_id]
      );
      
      // Group options by option_type
      const options = optionsResult.rows.reduce((acc, option) => {
        if (!acc[option.option_type]) {
          acc[option.option_type] = [];
        }
        acc[option.option_type].push({
          option_id: option.option_id,
          option_name: option.option_name,
          additional_price: parseFloat(option.additional_price)
        });
        return acc;
      }, {});
      
      return {
        ...item,
        options: options
      };
    }));
    
    const items = itemsWithOptions;

    // Format the response
    const response = {
      cart_id: cartData.user_id,  // Using user_id as cart_id
      user_id: cartData.user_id,
      total_items: cartData.total_items,
      total_price: parseFloat(cartData.total_price),
      items: items.map(item => ({
        cart_item_id: item.cart_item_id,
        product_id: item.product_id,
        name: item.name,
        image_url: item.image_url,
        quantity: item.quantity,
        price: parseFloat(item.price),
        selected_options: item.options || {}
      }))
    };

    res.json(response);
  } catch (error) {
    console.error('Error getting cart:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Add item to cart
export const addItemToCart = async (req, res) => {
  const client = await db.getConnection();
  try {
    await client.query('BEGIN');
    
    const userId = req.user.user_id;
    const { product_id, quantity = 1, options = [] } = req.body;

    if (!product_id) {
      return res.status(400).json({ error: 'Product ID is required' });
    }

    // Validate options if provided
    if (options && !Array.isArray(options)) {
      return res.status(400).json({ error: 'Options must be an array' });
    }

    // Check if product exists and get its price
    const productResult = await client.query(
      'SELECT price FROM products WHERE product_id = $1',
      [product_id]
    );

    if (productResult.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const productPrice = productResult.rows[0].price;

    // Check if item already in cart
    const existingItemResult = await client.query(
      `SELECT * FROM cart_items 
       WHERE user_id = $1 AND product_id = $2`,
      [userId, product_id]
    );
    
    let cartItemId;
    
    if (existingItemResult.rows.length > 0) {
      // Update quantity if item exists
      cartItemId = existingItemResult.rows[0].id;
      await client.query(
        `UPDATE cart_items 
         SET quantity = quantity + $1, updated_at = NOW()
         WHERE id = $2`,
        [quantity, cartItemId]
      );
    } else {
      // Add new item to cart
      const result = await client.query(
        `INSERT INTO cart_items 
         (user_id, product_id, quantity, price)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [userId, product_id, quantity, productPrice]
      );
      cartItemId = result.rows[0].id;
    }

    // Handle selected options
    if (options && options.length > 0) {
      // First, delete existing options for this cart item
      await client.query(
        'DELETE FROM cart_item_selected_options WHERE cart_item_id = $1',
        [cartItemId]
      );

      // Insert new options
      for (const option of options) {
        // Handle both formats: option can be a number or an object with option_id
        const optionId = typeof option === 'object' ? option.option_id : option;
        
        if (!optionId) {
          console.warn('Invalid option format:', option);
          continue;
        }

        await client.query(
          `INSERT INTO cart_item_selected_options 
           (cart_item_id, option_id)
           VALUES ($1, $2)
           ON CONFLICT (cart_item_id, option_id) DO NOTHING`,
          [cartItemId, optionId]
        );
      }
    }

    // The trigger will automatically update cart totals
    await client.query('COMMIT');
    
    // Return updated cart
    return await getCart(req, res);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error adding item to cart:', error);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
};

// Update cart item quantity
export const updateCartItem = async (req, res) => {
  const client = await db.getConnection();
  try {
    await client.query('BEGIN');
    
    const { item_id } = req.params;
    const { quantity } = req.body;
    const userId = req.user.user_id;

    if (quantity <= 0) {
      return res.status(400).json({ error: 'Quantity must be greater than 0' });
    }

    // Verify the item belongs to the user and update it
    const result = await client.query(
      `UPDATE cart_items 
       SET quantity = $1, updated_at = NOW()
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [quantity, item_id, userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Cart item not found or not authorized' });
    }

    await client.query('COMMIT');
    
    // Return updated cart
    return await getCart(req, res);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error updating cart item:', error);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
};

// Remove item from cart
export const removeItemFromCart = async (req, res) => {
  const client = await db.getConnection();
  try {
    await client.query('BEGIN');
    
    const { item_id } = req.params;
    const userId = req.user.user_id;

    // Delete the item if it belongs to the user
    const result = await client.query(
      `DELETE FROM cart_items 
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [item_id, userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Cart item not found or not authorized' });
    }

    await client.query('COMMIT');
    
    // Return updated cart
    return await getCart(req, res);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error removing item from cart:', error);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
};
