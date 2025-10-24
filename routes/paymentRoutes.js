import express from 'express';
import { 
  processPayment, 
  getUserCoins,
  addCoins,
  purchaseMenu,
  getUserTransactions,
  confirmOrder,
  cancelOrder,
  getUserOrderHistory
} from '../controllers/paymentController.js';
import { authorize } from '../middleware/auth.js';

const router = express.Router({ mergeParams: true });

// All routes in this file are prefixed with /api/payments

// Get user coins (user can check their own coins)
router.get('/users/:user_id/coins', authorize(), (req, res, next) => {
  // Allow users to check their own coins or admins to check any user
  if (req.params.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ 
      success: false,
      error: 'Not authorized to access this resource' 
    });
  }
  next();
}, getUserCoins);

// Add coins to user account (admin only)
router.post('/users/:user_id/add-coins', authorize(['admin']), addCoins);

// Process payment with coins
router.post('/process', authorize(), processPayment);

// Purchase menu items with coins
router.post('/purchase', authorize(), purchaseMenu);

// Get all transactions (admin only)
router.get('/transactions', authorize(['admin']), getUserTransactions);

// Confirm an order (admin only)
router.put('/orders/:order_id/confirm', authorize(['admin']), confirmOrder);

// Cancel an order (admin only)
router.put('/orders/:order_id/cancel', authorize(['admin']), cancelOrder);

// Get user's order history (user can view their own, admin can view any)
router.get('/users/:user_id/orders', authorize(), getUserOrderHistory);

export default router;
