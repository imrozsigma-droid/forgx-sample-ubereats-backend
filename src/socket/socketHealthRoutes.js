/**
 * 🏥 Socket Health Routes
 * Public endpoint to check WebSocket server status
 *
 * GET /api/socket/health  — is socket server running?
 * GET /api/socket/events  — list all supported events
 */

import { getConnectionStats, getIO } from './socketServer.js';
import { getSupportedEvents } from './eventBridge.js';

export function registerSocketHealthRoutes(app) {

  // Socket server health check
  app.get('/api/socket/health', (req, res) => {
    const io = getIO();
    const stats = getConnectionStats();
    res.json({
      status: io ? 'online' : 'offline',
      connections: stats.total,
      byTenant: stats.byTenant,
      timestamp: new Date().toISOString(),
    });
  });

  // List all supported socket events
  app.get('/api/socket/events', (req, res) => {
    res.json({
      events: getSupportedEvents(),
      rooms: {
        tenant: 'tenant:{tenantId}   — all users in a tenant',
        user:   'user:{userId}       — specific user only',
        record: '{entity}:{recordId} — watchers of a specific record',
        role:   'role:{tenantId}:{role} — users with a specific role',
      },
    });
  });
}
