import db from '../config/db.js';

export const processPayment = async (req, res) => {
  const { user_id, order_id, amount } = req.body;
  const client = await db.getConnection();

  try {
    await client.query('BEGIN');

    // 1. Get current coins with FOR UPDATE to lock the row
    const userResult = await client.query(
      'SELECT coins FROM users WHERE user_id = $1 FOR UPDATE',
      [user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ 
        success: false,
        error: 'User not found' 
      });
    }

    const currentCoins = parseInt(userResult.rows[0].coins);
    
    // 2. Check if coins are sufficient
    if (currentCoins < amount) {
      return res.status(400).json({
        success: false,
        error: 'Insufficient coins',
        current_coins: currentCoins,
        required: amount
      });
    }

    // 3. Deduct coins
    const newCoins = currentCoins - amount;
    await client.query(
      'UPDATE users SET coins = $1 WHERE user_id = $2',
      [newCoins, user_id]
    );

    // 4. Record transaction
    const transaction = await client.query(
      `INSERT INTO transactions 
       (user_id, order_id, amount, transaction_type, status)
       VALUES ($1, $2, $3, 'payment', 'completed')
       RETURNING *`,
      [user_id, order_id, amount]
    );

    // 5. Update order status if order_id is provided
    if (order_id) {
      await client.query(
        'UPDATE orders SET status = $1, payment_status = $2 WHERE order_id = $3',
        ['processing', 'paid', order_id]
      );
    }

    await client.query('COMMIT');
    
    res.json({
      success: true,
      message: 'Payment successful',
      new_balance: newCoins,
      transaction_id: transaction.rows[0].transaction_id
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Payment error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Payment processing failed',
      details: error.message 
    });
  } finally {
    client.release();
  }
};

export const getUserCoins = async (req, res) => {
  try {
    // Get user_id from params and validate it
    const user_id = parseInt(req.params.user_id);
    
    if (isNaN(user_id) || user_id <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid user ID. Must be a positive number.'
      });
    }

    // Get the current user from the request (added by auth middleware)
    const currentUser = req.user;
    
    // Check if the requested user is the same as the logged-in user or if admin
    if (currentUser.id !== user_id && currentUser.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Not authorized to access this resource'
      });
    }

    const result = await db.query(
      'SELECT user_id, full_name, email, coins FROM users WHERE user_id = $1',
      [user_id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ 
        success: false,
        error: 'User not found' 
      });
    }
    
    const user = result.rows[0];
    res.json({
      success: true,
      data: {
        user_id: user.user_id,
        username: user.full_name || user.email?.split('@')[0] || `user_${user.user_id}`,
        coins: parseInt(user.coins) || 0
      }
    });
  } catch (error) {
    console.error('Error getting user coins:', error);
    res.status(500).json({ 
      success: false,
      error: 'Internal server error' 
    });
  }
};

// Purchase menu items with coins
export const purchaseMenu = async (req, res) => {
  const client = await db.getConnection();
  
  try {
    await client.query('BEGIN');
    
    const { user_id, items, total_amount, address_id } = req.body;
    
    // 1. Verify user has enough coins
    const userResult = await client.query(
      'SELECT coins FROM users WHERE user_id = $1 FOR UPDATE',
      [user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ 
        success: false,
        error: 'User not found' 
      });
    }

    const currentCoins = parseInt(userResult.rows[0].coins) || 0;
    
    if (currentCoins < total_amount) {
      return res.status(400).json({
        success: false,
        error: 'Insufficient coins',
        current_coins: currentCoins,
        required: total_amount
      });
    }

    // 2. Deduct coins
    const newCoins = currentCoins - total_amount;
    await client.query(
      'UPDATE users SET coins = $1 WHERE user_id = $2',
      [newCoins, user_id]
    );

    // 3. Create order
    const orderResult = await client.query(
      `INSERT INTO orders 
       (user_id, address_id, total_amount, payment_method, status)
       VALUES ($1, $2, $3, 'coins', 'pending_delivery')
       RETURNING order_id`,
      [user_id, address_id, total_amount]
    );
    
    const orderId = orderResult.rows[0].order_id;

    // 4. Add order items
    for (const item of items) {
      await client.query(
        `INSERT INTO order_items 
         (order_id, product_id, quantity, price, price_per_unit)
         VALUES ($1, $2, $3, $4, $5)`,
        [orderId, item.product_id, item.quantity, item.price, item.price_per_unit || item.price]
      );
    }

    // Create transaction record with status 'pending_delivery' to match order status
    await client.query(
      `INSERT INTO transactions 
       (user_id, order_id, amount, transaction_type, status, description)
       VALUES ($1, $2, $3, 'purchase', 'pending_delivery', $4)`,
      [user_id, orderId, total_amount, `Payment for order #${orderId}`]
    );

    await client.query('COMMIT');
    
    res.json({
      success: true,
      message: 'Purchase successful',
      order_id: orderId,
      new_balance: newCoins
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Purchase error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Purchase failed',
      details: error.message 
    });
  } finally {
    client.release();
  }
};

export const getUserTransactions = async (req, res) => {
  try {
    const transactionsResult = await db.query(
      `SELECT 
        t.transaction_id, 
        t.user_id, 
        t.order_id, 
        t.amount, 
        t.transaction_type, 
        t.status, 
        t.description, 
        t.created_at,
        o.total_amount, 
        o.status as order_status,
        u.email as user_email, 
        u.full_name as user_name,
        u.order_type,
        json_build_object(
          'address_line1', ad.address_line1,
          'sub_district', ad.sub_district,
          'city', ad.city,
          'province', ad.province,
          'postal_code', ad.postal_code
        ) as primary_address
      FROM transactions t
      LEFT JOIN orders o ON t.order_id::text = o.order_id::text
      LEFT JOIN users u ON t.user_id::text = u.user_id::text
      LEFT JOIN addresses ad ON u.user_id::text = ad.user_id::text AND ad.is_default = true
      ORDER BY t.created_at DESC`
    );

    const transactionsWithItems = await Promise.all(
      transactionsResult.rows.map(async (tx) => {
        if (!tx.order_id) return { ...tx, items: [] };
        
        const itemsResult = await db.query(
          `SELECT 
            oi.order_item_id,
            oi.quantity,
            oi.price,
            oi.customizations,
            p.name as product_name,
            p.image_url as product_image
          FROM order_items oi
          LEFT JOIN products p ON oi.product_id::text = p.product_id::text
          WHERE oi.order_id = $1`,
          [tx.order_id]
        );
        
        return { ...tx, items: itemsResult.rows };
      })
    );
    
    return res.status(200).json({
      success: true,
      transactions: transactionsWithItems
    });
    
  } catch (error) {
    console.error('Error fetching transactions:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch transactions',
      details: error.message
    });
  }
};

// Confirm an order (update status to 'completed')
export const confirmOrder = async (req, res) => {
  const client = await db.getConnection();
  
  try {
    const { order_id } = req.params;
    
    // Verify order exists and get current status
    const orderResult = await client.query(
      'SELECT status FROM orders WHERE order_id = $1',
      [order_id]
    );
    
    if (orderResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Order not found'
      });
    }
    
    const currentStatus = orderResult.rows[0].status;
    
    // Check if order can be confirmed
    if (currentStatus === 'cancelled') {
      return res.status(400).json({
        success: false,
        error: 'Cannot confirm a cancelled order'
      });
    }
    
    if (currentStatus === 'completed') {
      return res.status(200).json({
        success: true,
        message: 'Order is already confirmed'
      });
    }
    
    // Start transaction
    await client.query('BEGIN');
    
    // 1. Update order status to completed
    await client.query(
      'UPDATE orders SET status = $1 WHERE order_id = $2',
      ['completed', order_id]
    );
    
    // 2. Also update the related transaction status
    await client.query(
      `UPDATE transactions 
       SET status = 'completed' 
       WHERE order_id = $1 AND transaction_type = 'purchase'`,
      [order_id]
    );
    
    await client.query('COMMIT');
    
    res.status(200).json({
      success: true,
      message: 'Order confirmed successfully',
      order_id: order_id,
      new_status: 'completed'
    });
    
  } catch (error) {
    console.error('Error confirming order:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to confirm order',
      details: error.message
    });
  } finally {
    client.release();
  }
};

// Cancel an order (update status to 'cancelled')
export const cancelOrder = async (req, res) => {
  const client = await db.getConnection();
  
  try {
    const { order_id } = req.params;
    
    // Verify order exists and get current status
    const orderResult = await client.query(
      'SELECT status, user_id, total_amount FROM orders WHERE order_id = $1',
      [order_id]
    );
    
    if (orderResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Order not found'
      });
    }
    
    const { status: currentStatus, user_id, total_amount } = orderResult.rows[0];
    
    // Check if order can be cancelled
    if (currentStatus === 'completed') {
      return res.status(400).json({
        success: false,
        error: 'Cannot cancel a completed order'
      });
    }
    
    if (currentStatus === 'cancelled') {
      return res.status(200).json({
        success: true,
        message: 'Order is already cancelled'
      });
    }
    
    // Start transaction
    await client.query('BEGIN');
    
    // Update order status to cancelled
    await client.query(
      'UPDATE orders SET status = $1 WHERE order_id = $2',
      ['cancelled', order_id]
    );
    
    // Refund coins if order was paid with coins
    if (currentStatus === 'pending_delivery' || currentStatus === 'processing') {
      await client.query(
        'UPDATE users SET coins = coins + $1 WHERE user_id = $2',
        [total_amount, user_id]
      );
    }
    
    await client.query('COMMIT');
    
    res.status(200).json({
      success: true,
      message: 'Order cancelled successfully',
      order_id: order_id,
      new_status: 'cancelled',
      refunded_amount: (currentStatus === 'pending_delivery' || currentStatus === 'processing') ? total_amount : 0
    });
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error cancelling order:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to cancel order',
      details: error.message
    });
  } finally {
    client.release();
  }
};

// Get user's order history
export const getUserOrderHistory = async (req, res) => {
  const { user_id } = req.params;
  const client = await db.getConnection();
  
  try {
    // Check if the user is authorized to view this order history
    // Users can view their own order history, admins can view any user's order history
    const userId = req.user.id.toString();
    const requestedUserId = user_id.toString();
    
    if (userId !== requestedUserId && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Not authorized to access this resource. You can only view your own order history.'
      });
    }
    
    // Get all orders for the user with order items and product details
    const ordersResult = await client.query(
      `SELECT 
        o.order_id,
        o.total_amount,
        o.status as order_status,
        o.order_date,
        o.payment_method,
        oi.order_item_id,
        oi.quantity,
        oi.price as item_price,
        oi.customizations,
        p.name as product_name,
        p.image_url as product_image
      FROM orders o
      LEFT JOIN order_items oi ON o.order_id = oi.order_id
      LEFT JOIN products p ON oi.product_id::text = p.product_id::text
      WHERE o.user_id = $1
      ORDER BY o.order_date DESC`,
      [user_id]
    );
    
    // Group order items by order
    const orders = [];
    let currentOrder = null;
    
    for (const row of ordersResult.rows) {
      if (!currentOrder || currentOrder.order_id !== row.order_id) {
        currentOrder = {
          order_id: row.order_id,
          total_amount: row.total_amount,
          status: row.order_status,
          order_date: row.order_date,
          payment_method: row.payment_method,
          items: []
        };
        orders.push(currentOrder);
      }
      
      if (row.order_item_id) {
        currentOrder.items.push({
          order_item_id: row.order_item_id,
          product_name: row.product_name,
          product_image: row.product_image,
          quantity: row.quantity,
          price: row.item_price,
          customizations: row.customizations
        });
      }
    }
    
    res.status(200).json({
      success: true,
      data: orders
    });
    
  } catch (error) {
    console.error('Error fetching order history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch order history',
      details: error.message
    });
  } finally {
    client.release();
  }
};

export const addCoins = async (req, res) => {
  const { user_id } = req.params;
  const { amount } = req.body;
  const client = await db.getConnection();

  try {
    await client.query('BEGIN');

    // Get current coins
    const userResult = await client.query(
      'SELECT coins FROM users WHERE user_id = $1 FOR UPDATE',
      [user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ 
        success: false,
        error: 'User not found' 
      });
    }

    const currentCoins = parseInt(userResult.rows[0].coins) || 0;
    const newCoins = currentCoins + parseInt(amount);

    // Update user's coins
    await client.query(
      'UPDATE users SET coins = $1 WHERE user_id = $2',
      [newCoins, user_id]
    );

    // Record transaction
    await client.query(
      `INSERT INTO transactions 
       (user_id, amount, transaction_type, status, description)
       VALUES ($1, $2, 'topup', 'completed', 'Added coins to account')`,
      [user_id, amount]
    );

    await client.query('COMMIT');
    
    res.json({
      success: true,
      message: 'Coins added successfully',
      new_balance: newCoins
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error adding coins:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to add coins' 
    });
  } finally {
    client.release();
  }
};
