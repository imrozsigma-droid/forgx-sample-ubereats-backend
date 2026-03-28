/**
 * 🔐 Socket Auth Middleware
 * Reusable auth helpers for socket event handlers
 */

import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

/**
 * Verify a token and return decoded payload
 * Used when you need to re-verify inside an event handler
 */
export function verifySocketToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

/**
 * Middleware wrapper for socket event handlers
 * Usage: socket.on('my:event', withAuth(socket, async (data) => { ... }))
 */
export function withAuth(socket, handler) {
  return async (data) => {
    if (!socket.userId || !socket.tenantId) {
      socket.emit('error', { message: 'Not authenticated' });
      return;
    }
    try {
      await handler(data);
    } catch (err) {
      console.error('Socket handler error:', err.message);
      socket.emit('error', { message: err.message });
    }
  };
}

/**
 * Require admin role for socket event
 */
export function requireAdminSocket(socket, handler) {
  return async (data) => {
    if (socket.role !== 'admin') {
      socket.emit('error', { message: 'Admin role required' });
      return;
    }
    try {
      await handler(data);
    } catch (err) {
      socket.emit('error', { message: err.message });
    }
  };
}
