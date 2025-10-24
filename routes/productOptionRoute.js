import express from 'express';
import { 
  getAllOptions, 
  createOption, 
  updateOption, 
  deleteOption 
} from '../controllers/productOptionController.js';
import { authorize } from '../middleware/auth.js';

const router = express.Router();

// Public routes
router.get('/', getAllOptions);

// Protected routes (require admin authentication)
router.post('/', authorize(['admin']), createOption);
router.put('/:id', authorize(['admin']), updateOption);
router.delete('/:id', authorize(['admin']), deleteOption);

export default router;
