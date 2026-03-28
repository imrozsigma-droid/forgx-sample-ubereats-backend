import express from 'express'
import { requireAuth } from '../middleware/authMiddleware.js'
import {
  getActiveConnections,
  broadcastToTenant,
  getMessageHistory
} from './websocketsService.js'

const router = express.Router()

router.get('/connections', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const result = await getActiveConnections(tenantId)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.post('/broadcast', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const { message, channel, targetRole } = req.body
    const result = await broadcastToTenant(tenantId, { type: channel || 'broadcast', data: message })
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.get('/history', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const { channel, limit, offset } = req.query
    const result = await getMessageHistory(tenantId, parseInt(limit) || 50, channel || null)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

export { router }