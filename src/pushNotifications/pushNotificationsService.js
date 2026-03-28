import { pool } from '../db/pg.js';

/**
 * @typedef {Object} PushNotification
 * @property {string} id - Notification UUID
 * @property {string} tenant_id - Tenant identifier
 * @property {string} user_id - Target user identifier
 * @property {string} title - Notification title
 * @property {string} body - Notification body
 * @property {string} category - Notification category
 * @property {Object} data - Additional payload data
 * @property {string} status - Notification status (pending, sent, failed, delivered)
 * @property {string} created_at - Creation timestamp
 */

/**
 * Creates a new push notification message for a specific user within a tenant
 * @param {string} tenantId - The tenant identifier
 * @param {string} userId - The target user identifier
 * @param {string} title - Notification title
 * @param {string} body - Notification body text
 * @param {string} type - Notification type category
 * @param {Object} [data={}] - Additional metadata payload
 * @returns {Promise<PushNotification>} The created notification record
 */
export async function createNotification(tenantId, userId, title, body, type, data = {}) {
  try {
    const result = await pool.query(
      `INSERT INTO push_messages (tenant_id, user_id, title, body, category, data, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending', NOW(), NOW())
       RETURNING *`,
      [tenantId, userId, title, body, type, JSON.stringify(data)]
    );
    return result.rows[0];
  } catch (error) {
    console.error('[createNotification] Error:', error);
    throw new Error(`Failed to create notification: ${error.message}`);
  }
}

/**
 * Retrieves all notifications for a specific user within a tenant
 * @param {string} tenantId - The tenant identifier
 * @param {string} userId - The user identifier
 * @param {Object} [options={}] - Query options
 * @param {number} [options.limit=50] - Maximum number of records to return
 * @param {number} [options.offset=0] - Number of records to skip
 * @param {boolean} [options.unreadOnly=false] - Whether to return only unread notifications (maps to pending/sent status)
 * @returns {Promise<PushNotification[]>} Array of notification records
 */
export async function getNotificationsForUser(tenantId, userId, options = {}) {
  try {
    const { limit = 50, offset = 0, unreadOnly = false } = options;

    let query = `
      SELECT pm.*
      FROM push_messages pm
      WHERE pm.tenant_id = $1
        AND pm.user_id = $2
    `;
    const params = [tenantId, userId];

    if (unreadOnly) {
      query += ` AND pm.clicked_at IS NULL`;
    }

    query += ` ORDER BY pm.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, offset);

    const result = await pool.query(query, params);
    return result.rows;
  } catch (error) {
    console.error('[getNotificationsForUser] Error:', error);
    throw new Error(`Failed to retrieve notifications: ${error.message}`);
  }
}

/**
 * Marks one or more notifications as read (clicked) for a user within a tenant
 * @param {string} tenantId - The tenant identifier
 * @param {string} userId - The user identifier
 * @param {string[]} notificationIds - Array of notification IDs to mark as read
 * @returns {Promise<PushNotification[]>} Array of updated notification records
 */
export async function markNotificationsAsRead(tenantId, userId, notificationIds) {
  try {
    if (!notificationIds || notificationIds.length === 0) {
      return [];
    }

    const placeholders = notificationIds.map((_, i) => `$${i + 3}`).join(', ');

    const result = await pool.query(
      `UPDATE push_messages
       SET clicked_at = NOW(), updated_at = NOW()
       WHERE tenant_id = $1
         AND user_id = $2
         AND id IN (${placeholders})
       RETURNING *`,
      [tenantId, userId, ...notificationIds]
    );

    return result.rows;
  } catch (error) {
    console.error('[markNotificationsAsRead] Error:', error);
    throw new Error(`Failed to mark notifications as read: ${error.message}`);
  }
}

/**
 * Sends a broadcast notification to all users of a specific role within a tenant
 * @param {string} tenantId - The tenant identifier
 * @param {string} role - Target user role (admin, user, driver, etc.)
 * @param {string} title - Notification title
 * @param {string} body - Notification body text
 * @param {string} type - Notification type category
 * @param {Object} [data={}] - Additional metadata payload
 * @returns {Promise<{count: number, notifications: PushNotification[]}>} Result with count and created notifications
 */
export async function broadcastNotificationToRole(tenantId, role, title, body, type, data = {}) {
  try {
    const usersResult = await pool.query(
      `SELECT id FROM users WHERE tenant_id = $1 AND role = $2 AND is_active = true`,
      [tenantId, role]
    );

    if (usersResult.rows.length === 0) {
      return { count: 0, notifications: [] };
    }

    const notifications = [];

    for (const user of usersResult.rows) {
      const notifResult = await pool.query(
        `INSERT INTO push_messages (tenant_id, user_id, title, body, category, data, status, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'pending', NOW(), NOW())
         RETURNING *`,
        [tenantId, user.id, title, body, type, JSON.stringify(data)]
      );
      notifications.push(notifResult.rows[0]);
    }

    return { count: notifications.length, notifications };
  } catch (error) {
    console.error('[broadcastNotificationToRole] Error:', error);
    throw new Error(`Failed to broadcast notification: ${error.message}`);
  }
}

/**
 * Updates the delivery status of a notification within a tenant
 * @param {string} tenantId - The tenant identifier
 * @param {string} notificationId - The notification identifier
 * @param {string} status - New status value (pending, sent, failed, delivered)
 * @param {Object} [metadata={}] - Optional metadata about the status update
 * @returns {Promise<PushNotification>} The updated notification record
 */
export async function updateNotificationStatus(tenantId, notificationId, status, metadata = {}) {
  try {
    const validStatuses = ['pending', 'sent', 'failed', 'delivered'];
    if (!validStatuses.includes(status)) {
      throw new Error(`Invalid status: ${status}. Must be one of: ${validStatuses.join(', ')}`);
    }

    const timestampField = {
      sent: 'sent_at',
      delivered: 'delivered_at',
      failed: 'failed_at',
    };

    let extraSet = '';
    const params = [status, JSON.stringify(metadata), tenantId, notificationId];

    if (timestampField[status]) {
      extraSet = `, ${timestampField[status]} = NOW()`;
    }

    if (status === 'failed' && metadata.reason) {
      extraSet += `, failure_reason = $${params.length + 1}`;
      params.push(metadata.reason);
    }

    const result = await pool.query(
      `UPDATE push_messages
       SET status = $1, metadata = metadata || $2::jsonb, updated_at = NOW()${extraSet}
       WHERE tenant_id = $3
         AND id = $4
       RETURNING *`,
      params
    );

    if (result.rows.length === 0) {
      throw new Error(`Notification not found or does not belong to tenant`);
    }

    return result.rows[0];
  } catch (error) {
    console.error('[updateNotificationStatus] Error:', error);
    throw new Error(`Failed to update notification status: ${error.message}`);
  }
}

/**
 * Retrieves unread notification count for a user within a tenant
 * @param {string} tenantId - The tenant identifier
 * @param {string} userId - The user identifier
 * @returns {Promise<{unread_count: number}>} Object containing the unread notification count
 */
export async function getUnreadNotificationCount(tenantId, userId) {
  try {
    const result = await pool.query(
      `SELECT COUNT(*) as unread_count
       FROM push_messages
       WHERE tenant_id = $1
         AND user_id = $2
         AND clicked_at IS NULL
         AND status NOT IN ('failed')`,
      [tenantId, userId]
    );

    return { unread_count: parseInt(result.rows[0].unread_count, 10) };
  } catch (error) {
    console.error('[getUnreadNotificationCount] Error:', error);
    throw new Error(`Failed to get unread notification count: ${error.message}`);
  }
}

/**
 * Deletes old notifications for a tenant beyond a retention period
 * @param {string} tenantId - The tenant identifier
 * @param {number} [retentionDays=30] - Number of days to retain notifications
 * @returns {Promise<{deleted_count: number}>} Object containing the number of deleted records
 */
export async function purgeOldNotifications(tenantId, retentionDays = 30) {
  try {
    const result = await pool.query(
      `DELETE FROM push_messages
       WHERE tenant_id = $1
         AND created_at < NOW() - INTERVAL '1 day' * $2
         AND clicked_at IS NOT NULL
       RETURNING id`,
      [tenantId, retentionDays]
    );

    return { deleted_count: result.rowCount };
  } catch (error) {
    console.error('[purgeOldNotifications] Error:', error);
    throw new Error(`Failed to purge old notifications: ${error.message}`);
  }
}

/**
 * Retrieves notifications related to a specific order for a tenant
 * @param {string} tenantId - The tenant identifier
 * @param {string} orderId - The order identifier
 * @param {string} [userId] - Optional user ID to filter by specific user
 * @returns {Promise<PushNotification[]>} Array of notification records related to the order
 */
export async function getNotificationsByOrder(tenantId, orderId, userId = null) {
  try {
    let query = `
      SELECT pm.*
      FROM push_messages pm
      WHERE pm.tenant_id = $1
        AND pm.data->>'order_id' = $2
    `;
    const params = [tenantId, orderId];

    if (userId) {
      query += ` AND pm.user_id = $3`;
      params.push(userId);
    }

    query += ` ORDER BY pm.created_at DESC`;

    const result = await pool.query(query, params);
    return result.rows;
  } catch (error) {
    console.error('[getNotificationsByOrder] Error:', error);
    throw new Error(`Failed to retrieve order notifications: ${error.message}`);
  }
}