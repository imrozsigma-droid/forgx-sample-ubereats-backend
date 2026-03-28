/**
 * 🛡️ Socket Admin Routes
 * Monitor and manage WebSocket connections
 *
 * GET  /api/admin/sockets          — connection stats
 * GET  /api/admin/sockets/active   — all active connections
 * POST /api/admin/sockets/broadcast — broadcast to all tenants
 */

import { requireAuth } from '../middleware/authMiddleware.js';
import { getConnectionStats, getActiveConnections, broadcastToTenant } from '../socket/socketServer.js';

export function registerSocketAdminRoutes(app) {

  // Connection stats
  app.get('/api/admin/sockets', requireAuth, async (req, res) => {
    try {
      if (req.context.role !== 'admin') {
        return res.status(403).json({ error: 'Admin only' });
      }
      res.json({ data: getConnectionStats() });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // All active connections
  app.get('/api/admin/sockets/active', requireAuth, async (req, res) => {
    try {
      if (req.context.role !== 'admin') {
        return res.status(403).json({ error: 'Admin only' });
      }
      const connections = getActiveConnections();
      // Filter to only show connections for this admin's tenant
      const tenantConnections = connections.filter(
        c => c.tenantId === req.context.tenant_id
      );
      res.json({ data: tenantConnections, count: tenantConnections.length });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Broadcast message to entire tenant
  app.post('/api/admin/sockets/broadcast', requireAuth, async (req, res) => {
    try {
      if (req.context.role !== 'admin') {
        return res.status(403).json({ error: 'Admin only' });
      }
      const { event = 'admin:broadcast', message } = req.body;
      if (!message) return res.status(400).json({ error: 'message required' });

      broadcastToTenant(req.context.tenant_id, event, {
        message,
        sentBy: req.context.user_id,
      });

      res.json({ success: true, event, message });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
