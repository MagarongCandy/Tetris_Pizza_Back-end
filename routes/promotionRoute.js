import express from "express";
import * as promotionController from "../controllers/promotionController.js";
import { authorize } from "../middleware/auth.js";
const protect = authorize(); // This will require any authenticated user

const router = express.Router();

// Public routes (no authentication required)
router.get('/', promotionController.getAllPromotions);
router.get('/:id', promotionController.getPromotionById);

// Protected routes (authentication required)
router.post('/', protect, promotionController.postPromotion);
router.put('/:id', protect, promotionController.putPromotion);
router.delete('/:id', protect, promotionController.deletePromotion);

export default router;