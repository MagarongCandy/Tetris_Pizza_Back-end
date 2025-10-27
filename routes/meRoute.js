import express from 'express';
import { getMe, updateUser, addTestBalance } from '../controllers/meController.js';

const router = express.Router();

router.get('/', getMe);

// Update user profile
router.patch('/', updateUser);

// Add test balance for the logged-in user
router.post('/add-balance', addTestBalance);

export default router;
