import database from '../services/database.js';
import auditLogService from '../services/auditLogService.js';

export async function createLog(req, res) {
  try {
    // Get user info from the authenticated request
    const userId = req.user?.id || req.user?.user_id || null;
    const username = req.user?.username || req.user?.email || 'system';
    const { actionType, details } = req.body;
    const ipAddress = req.ip || req.connection.remoteAddress || req.socket.remoteAddress || 'unknown';

    // Debug logging
    console.log('=== AUDIT LOG REQUEST ===');
    console.log('User from token:', req.user);
    console.log('Request body:', req.body);
    console.log('IP Address:', ipAddress);
    console.log('=========================');

    // Basic validation
    if (!actionType || !details) {
      console.error('Missing required fields:', { actionType, details });
      return res.status(400).json({ 
        message: 'actionType and details are required.',
        received: { actionType, details }
      });
    }

    // Ensure details is a string
    const logDetails = typeof details === 'string' ? details : JSON.stringify(details);
    
    // Create log entry with full_name
    const logEntry = await auditLogService.logAction(
      userId,
      req.user?.full_name || 'System', // Use full_name from the user object
      actionType,
      logDetails,
      ipAddress
    );

    return res.status(201).json({ 
      success: true,
      message: 'Log entry created successfully',
      logId: logEntry.log_id,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error creating log entry:', {
      error: error.message,
      stack: error.stack,
      body: req.body,
      user: req.user,
      headers: req.headers
    });
    
    return res.status(500).json({ 
      success: false,
      message: 'Failed to create log entry',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}

export async function getLogs(req, res) {
  const {
    page = 1,
    limit = 20,
    userId,
    actionType,
    startDate,
    endDate,
  } = req.query;

  try {
    let query = `SELECT * FROM audit_logs`;
    let countQuery = `SELECT COUNT(*) FROM audit_logs`;
    const whereClauses = [];
    const queryParams = [];
    let paramIndex = 1;

    if (userId) {
      whereClauses.push(`user_id = $${paramIndex++}`);
      queryParams.push(userId);
    }
    if (actionType) {
      whereClauses.push(`action_type = $${paramIndex++}`);
      queryParams.push(actionType);
    }
    if (startDate) {
      whereClauses.push(`"timestamp" >= $${paramIndex++}`);
      queryParams.push(startDate);
    }
    if (endDate) {
      whereClauses.push(`"timestamp" <= $${paramIndex++}`);
      queryParams.push(endDate);
    }

    if (whereClauses.length > 0) {
      const whereString = whereClauses.join(' AND ');
      query += ` WHERE ${whereString}`;
      countQuery += ` WHERE ${whereString}`;
    }

    query += ` ORDER BY "timestamp" DESC`;

    // Get total count for pagination
    const totalResult = await database.query(countQuery, queryParams);
    const totalLogs = parseInt(totalResult.rows[0].count, 10);
    const totalPages = Math.ceil(totalLogs / limit);

    // Add pagination to the main query
    const offset = (page - 1) * limit;
    query += ` LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
    queryParams.push(limit, offset);

    // Get the logs
    const result = await database.query(query, queryParams);

    return res.status(200).json({
      logs: result.rows,
      pagination: {
        currentPage: parseInt(page, 10),
        totalPages,
        totalLogs,
      },
    });
  } catch (error) {
    console.error('Database Query Error:', error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการดึงข้อมูลบันทึก.' });
  }
}
