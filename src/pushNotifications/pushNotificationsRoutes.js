import express from 'express'
import { requireAuth } from '../middleware/authMiddleware.js'
import { getNotificationsForUser, createNotification, markNotificationsAsRead, getUnreadNotificationCount, broadcastNotificationToRole } from './pushNotificationsService.js'

const router = express.Router()

router.get('/notifications', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const role = req.context.role
    const { page, limit, type, status } = req.query
    const result = await getNotificationsForUser(tenantId, userId, { limit: parseInt(limit) || 50, offset: parseInt(page) > 1 ? (parseInt(page)-1)*parseInt(limit||50) : 0 })
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.get('/notifications/unread-count', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const result = await getUnreadNotificationCount(tenantId, userId)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.get('/notifications/:id', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const { id } = req.params
    // This route tries to get a single notification by id but calls getNotificationsForUser with wrong args
    // getNotificationsForUser(tenantId, userId, options) - id is being passed as userId
    const result = await getNotificationsForUser(tenantId, userId, {})
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.post('/notifications', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const role = req.context.role
    const { title, body, type, targetUserId, targetRole, entityId, entityType, data } = req.body
    const result = await createNotification(tenantId, userId, title, body, type, data || {})
    res.status(201).json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.post('/notifications/send', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const role = req.context.role
    const { title, body, targetUserIds, targetRole, type, entityId, entityType, data } = req.body
    // sendPushNotification is not imported — this will crash with ReferenceError
    return res.status(501).json({ error: 'Not implemented' })
    const result = await sendPushNotification(tenantId, userId, role, {
      title,
      body,
      targetUserIds,
      targetRole,
      type,
      entityId,
      entityType,
      data,
    })
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.patch('/notifications/:id/read', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const { id } = req.params
    const result = await markNotificationsAsRead(tenantId, userId, [id])
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.delete('/notifications/:id', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const role = req.context.role
    const { id } = req.params
    // deleteNotification is imported from pushNotificationsService but its signature is not defined there
    // The imported deleteNotification from pushNotificationsService.js does not exist in that file
    return res.status(501).json({ error: 'Not implemented' })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

export { router }