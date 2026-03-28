import express from 'express'
import { requireAuth } from '../middleware/authMiddleware.js'
import {
  getRestaurantRecommendations,
  getTrendingItems,
  getPersonalizedRecommendations
} from './recommendationsService.js'

const router = express.Router()

router.get('/customer/:customerId', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const { customerId } = req.params
    const result = await getRestaurantRecommendations(tenantId, customerId)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.get('/menu/popular', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const { limit, restaurantId } = req.query
    const result = await getTrendingItems(tenantId, 7, limit ? parseInt(limit) : 10)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.get('/restaurants', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const { customerId, limit } = req.query
    const result = await getRestaurantRecommendations(tenantId, customerId, limit ? parseInt(limit) : 10)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

export { router }