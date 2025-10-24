import express from 'express';
import { getLogs, createLog } from '../controllers/auditLogController.js';
import { authorize } from '../middleware/auth.js';

const router = express.Router();

// @route   GET /api/logs
// @desc    Get all audit logs (paginated, filterable)
// @access  Private (Admin only)
router.get('/', authorize(['admin']), getLogs);

// @route   POST /api/logs
// @desc    Create a new log entry
// @access  Private (requires authentication)
router.post('/', authorize(), createLog);

export default router;
