import { pool } from '../db/pg.js';

/**
 * @typedef {Object} WebSocketClient
 * @property {string} userId - The user ID associated with the connection
 * @property {string} tenantId - The tenant ID associated with the connection
 * @property {string} role - The role of the connected user
 * @property {WebSocket} socket - The WebSocket connection object
 */

/** @type {Map<string, Map<string, WebSocketClient>>} - tenantId -> userId -> client */
const connectedClients = new Map();

/**
 * Registers a new WebSocket client connection and persists session info to DB
 * @param {string} tenantId - The tenant ID
 * @param {string} userId - The user ID
 * @param {string} role - The user's role
 * @param {WebSocket} socket - The WebSocket connection
 * @returns {Promise<Object>} The registered connection record
 */
export async function registerConnection(tenantId, userId, role, socket) {
  try {
    if (!connectedClients.has(tenantId)) {
      connectedClients.set(tenantId, new Map());
    }

    const tenantClients = connectedClients.get(tenantId);
    tenantClients.set(userId, { userId, tenantId, role, socket });

    const result = await pool.query(
      `INSERT INTO websocket_connections (tenant_id, user_id, role, connected_at, is_active)
       VALUES ($1, $2, $3, NOW(), true)
       ON CONFLICT (tenant_id, user_id)
       DO UPDATE SET connected_at = NOW(), is_active = true, role = $3
       RETURNING *`,
      [tenantId, userId, role]
    );

    return result.rows[0];
  } catch (error) {
    console.error('[WebSocket] registerConnection error:', error);
    throw error;
  }
}

/**
 * Removes a WebSocket client connection and marks session as inactive in DB
 * @param {string} tenantId - The tenant ID
 * @param {string} userId - The user ID
 * @returns {Promise<boolean>} True if successfully deregistered
 */
export async function deregisterConnection(tenantId, userId) {
  try {
    const tenantClients = connectedClients.get(tenantId);
    if (tenantClients) {
      tenantClients.delete(userId);
      if (tenantClients.size === 0) {
        connectedClients.delete(tenantId);
      }
    }

    await pool.query(
      `UPDATE websocket_connections
       SET is_active = false, disconnected_at = NOW()
       WHERE tenant_id = $1 AND user_id = $2`,
      [tenantId, userId]
    );

    return true;
  } catch (error) {
    console.error('[WebSocket] deregisterConnection error:', error);
    throw error;
  }
}

/**
 * Broadcasts a notification message to all active clients within a tenant
 * @param {string} tenantId - The tenant ID
 * @param {Object} payload - The message payload to broadcast
 * @param {string} payload.type - The event type
 * @param {Object} payload.data - The event data
 * @param {string|null} [excludeUserId=null] - Optional user ID to exclude from broadcast
 * @returns {Promise<number>} The number of clients the message was sent to
 */
export async function broadcastToTenant(tenantId, payload, excludeUserId = null) {
  try {
    const tenantClients = connectedClients.get(tenantId);
    if (!tenantClients || tenantClients.size === 0) {
      return 0;
    }

    const message = JSON.stringify(payload);
    let sentCount = 0;

    for (const [userId, client] of tenantClients.entries()) {
      if (excludeUserId && userId === excludeUserId) continue;

      try {
        if (client.socket && client.socket.readyState === 1) {
          client.socket.send(message);
          sentCount++;
        }
      } catch (sendError) {
        console.error(`[WebSocket] Failed to send to user ${userId}:`, sendError);
      }
    }

    await pool.query(
      `INSERT INTO websocket_messages (tenant_id, event_name, payload, message_type, created_at, updated_at)
       VALUES ($1, $2, $3, 'broadcast', NOW(), NOW())`,
      [tenantId, payload.type, JSON.stringify(payload.data)]
    );

    return sentCount;
  } catch (error) {
    console.error('[WebSocket] broadcastToTenant error:', error);
    throw error;
  }
}

/**
 * Sends a direct message to a specific user within a tenant
 * @param {string} tenantId - The tenant ID
 * @param {string} targetUserId - The target user's ID
 * @param {Object} payload - The message payload
 * @param {string} payload.type - The event type
 * @param {Object} payload.data - The event data
 * @returns {Promise<boolean>} True if message was delivered, false if user not connected
 */
export async function sendToUser(tenantId, targetUserId, payload) {
  try {
    const tenantClients = connectedClients.get(tenantId);
    if (!tenantClients) {
      return false;
    }

    const client = tenantClients.get(targetUserId);
    if (!client || !client.socket || client.socket.readyState !== 1) {
      return false;
    }

    const message = JSON.stringify(payload);
    client.socket.send(message);

    await pool.query(
      `INSERT INTO websocket_messages (tenant_id, event_name, payload, recipient_id, message_type, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'direct', NOW(), NOW())`,
      [tenantId, payload.type, JSON.stringify(payload.data), targetUserId]
    );

    return true;
  } catch (error) {
    console.error('[WebSocket] sendToUser error:', error);
    throw error;
  }
}

/**
 * Broadcasts a notification to all users with a specific role within a tenant
 * @param {string} tenantId - The tenant ID
 * @param {string} role - The role to target (e.g., 'admin', 'user')
 * @param {Object} payload - The message payload
 * @param {string} payload.type - The event type
 * @param {Object} payload.data - The event data
 * @returns {Promise<number>} The number of clients the message was sent to
 */
export async function broadcastToRole(tenantId, role, payload) {
  try {
    const tenantClients = connectedClients.get(tenantId);
    if (!tenantClients || tenantClients.size === 0) {
      return 0;
    }

    const message = JSON.stringify(payload);
    let sentCount = 0;

    for (const [userId, client] of tenantClients.entries()) {
      if (client.role !== role) continue;

      try {
        if (client.socket && client.socket.readyState === 1) {
          client.socket.send(message);
          sentCount++;
        }
      } catch (sendError) {
        console.error(`[WebSocket] Failed to send to user ${userId} with role ${role}:`, sendError);
      }
    }

    await pool.query(
      `INSERT INTO websocket_messages (tenant_id, event_name, payload, message_type, entity_type, created_at, updated_at)
       VALUES ($1, $2, $3, 'broadcast', $4, NOW(), NOW())`,
      [tenantId, payload.type, JSON.stringify(payload.data), role]
    );

    return sentCount;
  } catch (error) {
    console.error('[WebSocket] broadcastToRole error:', error);
    throw error;
  }
}

/**
 * Retrieves recent WebSocket message history for a tenant
 * @param {string} tenantId - The tenant ID
 * @param {number} [limit=50] - Maximum number of messages to retrieve
 * @param {string|null} [eventType=null] - Optional filter by event type
 * @returns {Promise<Array>} Array of recent message records
 */
export async function getMessageHistory(tenantId, limit = 50, eventType = null) {
  try {
    let query;
    let params;

    if (eventType) {
      query = `SELECT id, tenant_id, room_id, sender_id, recipient_id, socket_id,
                      event_name, payload, entity_type, entity_id, message_type,
                      is_delivered, delivered_at, is_read, read_at, created_at, updated_at
               FROM websocket_messages
               WHERE tenant_id = $1 AND event_name = $2
               ORDER BY created_at DESC
               LIMIT $3`;
      params = [tenantId, eventType, limit];
    } else {
      query = `SELECT id, tenant_id, room_id, sender_id, recipient_id, socket_id,
                      event_name, payload, entity_type, entity_id, message_type,
                      is_delivered, delivered_at, is_read, read_at, created_at, updated_at
               FROM websocket_messages
               WHERE tenant_id = $1
               ORDER BY created_at DESC
               LIMIT $2`;
      params = [tenantId, limit];
    }

    const result = await pool.query(query, params);
    return result.rows;
  } catch (error) {
    console.error('[WebSocket] getMessageHistory error:', error);
    throw error;
  }
}

/**
 * Retrieves all currently active WebSocket connections for a tenant from the database
 * @param {string} tenantId - The tenant ID
 * @returns {Promise<Array>} Array of active connection records with user details
 */
export async function getActiveConnections(tenantId) {
  try {
    const result = await pool.query(
      `SELECT wc.id, wc.tenant_id, wc.user_id, wc.role, wc.socket_id,
              wc.email, wc.ip_address, wc.user_agent, wc.connected_at,
              wc.last_ping_at, wc.is_active
       FROM websocket_connections wc
       WHERE wc.tenant_id = $1 AND wc.is_active = true
       ORDER BY wc.connected_at DESC`,
      [tenantId]
    );

    return result.rows;
  } catch (error) {
    console.error('[WebSocket] getActiveConnections error:', error);
    throw error;
  }
}

/**
 * Sends an order status update notification to relevant users within a tenant
 * @param {string} tenantId - The tenant ID
 * @param {string} orderId - The order ID that was updated
 * @param {string} newStatus - The new status of the order
 * @param {string} customerId - The customer user ID to notify
 * @returns {Promise<Object>} Result containing delivery counts to customer and admins
 */
export async function notifyOrderStatusUpdate(tenantId, orderId, newStatus, customerId) {
  try {
    const orderResult = await pool.query(
      `SELECT o.id, o.status, o.total_amount, o.tenant_id
       FROM orders o
       WHERE o.id = $1 AND o.tenant_id = $2`,
      [orderId, tenantId]
    );

    if (orderResult.rows.length === 0) {
      throw new Error(`Order ${orderId} not found for tenant ${tenantId}`);
    }

    const order = orderResult.rows[0];

    const customerPayload = {
      type: 'ORDER_STATUS_UPDATE',
      data: {
        orderId: order.id,
        status: newStatus,
        totalAmount: order.total_amount,
        timestamp: new Date().toISOString(),
      },
    };

    const adminPayload = {
      type: 'ADMIN_ORDER_STATUS_UPDATE',
      data: {
        orderId: order.id,
        status: newStatus,
        customerId,
        totalAmount: order.total_amount,
        timestamp: new Date().toISOString(),
      },
    };

    const customerDelivered = await sendToUser(tenantId, customerId, customerPayload);
    const adminCount = await broadcastToRole(tenantId, 'admin', adminPayload);

    return {
      customerNotified: customerDelivered,
      adminCount,
    };
  } catch (error) {
    console.error('[WebSocket] notifyOrderStatusUpdate error:', error);
    throw error;
  }
}

/**
 * Cleans up stale/inactive connections from the database for a given tenant
 * @param {string} tenantId - The tenant ID
 * @param {number} [staleMinutes=60] - Number of minutes after which a connection is considered stale
 * @returns {Promise<number>} The number of stale connections cleaned up
 */
export async function cleanupStaleConnections(tenantId, staleMinutes = 60) {
  try {
    const result = await pool.query(
      `UPDATE websocket_connections
       SET is_active = false, disconnected_at = NOW(), updated_at = NOW()
       WHERE tenant_id = $1
         AND is_active = true
         AND connected_at < NOW() - INTERVAL '1 minute' * $2
       RETURNING id`,
      [tenantId, staleMinutes]
    );

    const cleanedCount = result.rows.length;

    if (cleanedCount > 0) {
      const tenantClients = connectedClients.get(tenantId);
      if (tenantClients) {
        for (const [userId, client] of tenantClients.entries()) {
          if (!client.socket || client.socket.readyState !== 1) {
            tenantClients.delete(userId);
          }
        }
        if (tenantClients.size === 0) {
          connectedClients.delete(tenantId);
        }
      }
    }

    return cleanedCount;
  } catch (error) {
    console.error('[WebSocket] cleanupStaleConnections error:', error);
    throw error;
  }
}

/**
 * Returns the count of currently connected in-memory clients for a tenant
 * @param {string} tenantId - The tenant ID
 * @returns {number} The number of active in-memory connections for the tenant
 */
export function getInMemoryConnectionCount(tenantId) {
  const tenantClients = connectedClients.get(tenantId);
  return tenantClients ? tenantClients.size : 0;
}