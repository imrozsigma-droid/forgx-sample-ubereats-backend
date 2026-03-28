/**
 * 🔌 Socket Middleware
 * Attaches the Socket.io instance to every request
 * so route handlers can emit events without importing io directly.
 *
 * Usage in routes (optional — emitSocketEvent() works without this):
 *   req.io.to('tenant:abc').emit('custom:event', data);
 */

import { getIO } from './socketServer.js';

export function socketMiddleware(req, res, next) {
  req.io = getIO();
  next();
}
