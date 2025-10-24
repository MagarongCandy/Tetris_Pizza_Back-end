import express from 'express';
import { 
    getAllProducts, 
    postProduct, 
    putProduct, 
    deleteProduct,
    getProductsByCategoryId,
    getProductOptionsById,
    getProductsBycategories
} from '../controllers/productController.js';
import { authorize } from '../middleware/auth.js';

const router = express.Router();

// Public routes
router.get('/', getAllProducts);
router.get('/category/:categoryName', getProductsBycategories);
router.get('/category/id/:category_id', getProductsByCategoryId);
router.get('/:id/options', getProductOptionsById);
// Using getProductsBycategories to get a single product by ID
router.get('/:id', (req, res) => {
    // We'll use the category route but pass the product ID as a category name
    // This is a temporary solution - you might want to create a proper getProductById function
    req.params.categoryName = req.params.id;
    getProductsBycategories(req, res);
});

// Protected routes (require authentication and admin role)
router.post('/', authorize(['admin']), postProduct);
router.route('/:id')
    .put(authorize(['admin']), putProduct)
    .delete(authorize(['admin']), deleteProduct);

export default router;
