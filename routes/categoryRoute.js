import express from 'express';
import { 
    getAllCategories, 
    createCategory, 
    updateCategory, 
    deleteCategory,
    reorderCategories
} from '../controllers/categoryController.js';
import { authorize } from '../middleware/auth.js';

const router = express.Router();

// Public routes
router.get('/', getAllCategories);

// Protected routes (require admin role)
router.post('/', authorize(['admin']), createCategory);
router.patch('/reorder', authorize(['admin']), reorderCategories);
router.route('/:id')
    .put(authorize(['admin']), updateCategory)
    .delete(authorize(['admin']), deleteCategory);

export default router;
