import database from './database.js';

/**
 * Records an action in the audit log.
 * @param {number | null} userId - The ID of the user performing the action. Can be null for system actions.
 * @param {string | null} fullName - The full name of the user.
 * @param {string} actionType - The type of action performed (e.g., 'CREATE_PRODUCT').
 * @param {string} details - A description of the action.
 * @param {string | null} ipAddress - The IP address of the user.
 */
export async function logAction(userId, fullName, actionType, details, ipAddress) {
  try {
    const query = `
      INSERT INTO audit_logs (
        user_id, 
        username, 
        action_type, 
        details, 
        ip_address
      ) VALUES ($1, $2, $3, $4, $5)
      RETURNING log_id
    `;
    
    // Use fullName as the username in the database
    const username = fullName;
    
    const values = [
      userId,
      username,
      actionType,
      typeof details === 'object' ? JSON.stringify(details) : details,
      ipAddress
    ];

     const result = await database.query(query, values);
    return result.rows[0];
  } catch (error) {
    console.error('Error in logAction:', {
      error: error.message,
      stack: error.stack,
      userId,
      username,
      actionType
    });
    throw error; // Re-throw to be handled by the controller
  }
}

export default {
  logAction,
};
