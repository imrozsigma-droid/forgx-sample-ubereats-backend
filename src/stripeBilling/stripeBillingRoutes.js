import express from 'express'
import { requireAuth } from '../middleware/authMiddleware.js'
import {
  getOrCreateStripeCustomer,
  getOrCreateStripeCustomer,
  cancelSubscription,
  getSubscription,
  listInvoices,
  createPaymentIntent,
  getPaymentMethods,
  attachPaymentMethod,
  detachPaymentMethod,
  getBillingPortalSession,
} from './stripeBillingService.js'

const router = express.Router()

router.get('/customer', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const result = await getOrCreateStripeCustomer(tenantId, userId)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.post('/subscription', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const { priceId, paymentMethodId } = req.body
    const result = await getOrCreateStripeCustomer(tenantId, userId, priceId, paymentMethodId)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.delete('/subscription/:subscriptionId', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const { subscriptionId } = req.params
    const result = await cancelSubscription(tenantId, subscriptionId)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.get('/subscription/:subscriptionId', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const { subscriptionId } = req.params
    const result = await getSubscription(tenantId, subscriptionId)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.get('/invoices', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const result = await listInvoices(tenantId, userId)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.post('/payment-intent', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const { amount, currency, orderId } = req.body
    const result = await createPaymentIntent(tenantId, userId, amount, currency, orderId)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.get('/payment-methods', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const result = await getPaymentMethods(tenantId, userId)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.post('/payment-methods/attach', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const { paymentMethodId } = req.body
    const result = await attachPaymentMethod(tenantId, userId, paymentMethodId)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.delete('/payment-methods/:paymentMethodId', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const { paymentMethodId } = req.params
    const result = await detachPaymentMethod(tenantId, paymentMethodId)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

router.post('/portal-session', requireAuth, async (req, res) => {
  try {
    const tenantId = req.context.tenant_id
    const userId = req.context.user_id
    const { returnUrl } = req.body
    const result = await getBillingPortalSession(tenantId, userId, returnUrl)
    res.json({ data: result })
  } catch (err) {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message })
  }
})

export { router }