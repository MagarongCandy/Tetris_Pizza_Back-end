import express from 'express';
import { getCart, addItemToCart, updateCartItem, removeItemFromCart } from '../controllers/cartController.js';
import { authorize } from '../middleware/auth.js';

const router = express.Router();

// Get user's cart
router.get('/', authorize(['user', 'admin']), getCart);

// Add item to cart
router.post('/items', authorize(['user', 'admin']), addItemToCart);

// Update cart item quantity
router.put('/items/:item_id', authorize(['user', 'admin']), updateCartItem);

// Remove item from cart
router.delete('/items/:item_id', authorize(['user', 'admin']), removeItemFromCart);

export default router;
