import Stripe from 'stripe';
import { pool } from '../db/pg.js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2023-10-16',
});

/**
 * Creates or retrieves a Stripe customer for a user and stores the mapping.
 * @param {string} tenantId - The tenant ID for multi-tenant isolation.
 * @param {string} userId - The user ID to create/retrieve a Stripe customer for.
 * @returns {Promise<object>} The Stripe customer object.
 */
export async function getOrCreateStripeCustomer(tenantId, userId) {
  try {
    const existingResult = await pool.query(
      `SELECT stripe_customer_id, email, name FROM stripe_customers WHERE user_id = $1 AND tenant_id = $2`,
      [userId, tenantId]
    );

    if (existingResult.rows.length > 0) {
      const existing = existingResult.rows[0];
      const customer = await stripe.customers.retrieve(existing.stripe_customer_id);
      return customer;
    }

    const userResult = await pool.query(
      `SELECT email, first_name || ' ' || last_name as name FROM users WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
      [userId, tenantId]
    );

    let email = null;
    let name = null;

    if (userResult.rows.length > 0) {
      email = userResult.rows[0].email;
      name = userResult.rows[0].name;
    }

    const customer = await stripe.customers.create({
      email,
      name,
      metadata: {
        tenant_id: tenantId,
        user_id: userId,
      },
    });

    await pool.query(
      `INSERT INTO stripe_customers (tenant_id, user_id, stripe_customer_id, email, name, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
       ON CONFLICT (stripe_customer_id) DO NOTHING`,
      [tenantId, userId, customer.id, customer.email || '', customer.name || null]
    );

    return customer;
  } catch (error) {
    console.error('[getOrCreateStripeCustomer] Error:', error);
    throw error;
  }
}

/**
 * Creates a Stripe PaymentIntent for an order and records it in the stripe_payment_intents table.
 * @param {string} tenantId - The tenant ID for multi-tenant isolation.
 * @param {string} userId - The user placing the order.
 * @param {string} orderId - The order ID to create a payment intent for.
 * @param {number} amountInCents - The amount to charge in cents.
 * @param {string} currency - The currency code (e.g., 'usd').
 * @returns {Promise<object>} The created Stripe PaymentIntent and payment intent record.
 */
export async function createPaymentIntent(tenantId, userId, amountInCents, currency = 'usd', orderId) {
  try {
    const customer = await getOrCreateStripeCustomer(tenantId, userId);

    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountInCents,
      currency,
      customer: customer.id,
      metadata: {
        tenant_id: tenantId,
        user_id: userId,
        order_id: orderId,
      },
    });

    const paymentIntentResult = await pool.query(
      `INSERT INTO stripe_payment_intents (tenant_id, user_id, order_id, stripe_payment_intent_id, stripe_customer_id, amount, currency, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
       RETURNING *`,
      [tenantId, userId, orderId, paymentIntent.id, customer.id, amountInCents, currency, 'requires_payment_method']
    );

    return {
      paymentIntent,
      record: paymentIntentResult.rows[0],
    };
  } catch (error) {
    console.error('[createPaymentIntent] Error:', error);
    throw error;
  }
}

/**
 * Handles a Stripe webhook event to update stripe_payment_intents status.
 * @param {string} tenantId - The tenant ID for multi-tenant isolation.
 * @param {string} stripeSignature - The Stripe-Signature header value.
 * @param {Buffer} rawBody - The raw request body buffer.
 * @returns {Promise<object>} The processed event result.
 */
export async function handleStripeWebhook(tenantId, stripeSignature, rawBody) {
  try {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    let event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, stripeSignature, webhookSecret);
    } catch (err) {
      throw new Error(`Webhook signature verification failed: ${err.message}`);
    }

    const paymentIntent = event.data.object;

    switch (event.type) {
      case 'payment_intent.succeeded': {
        const piResult = await pool.query(
          `UPDATE stripe_payment_intents SET status = $1, amount_received = $2, updated_at = NOW()
           WHERE stripe_payment_intent_id = $3 AND tenant_id = $4
           RETURNING *`,
          ['succeeded', paymentIntent.amount_received || paymentIntent.amount, paymentIntent.id, tenantId]
        );

        return { event: event.type, status: 'processed', paymentIntentId: paymentIntent.id, record: piResult.rows[0] || null };
      }

      case 'payment_intent.payment_failed': {
        await pool.query(
          `UPDATE stripe_payment_intents SET status = $1, updated_at = NOW()
           WHERE stripe_payment_intent_id = $2 AND tenant_id = $3`,
          ['requires_payment_method', paymentIntent.id, tenantId]
        );

        return { event: event.type, status: 'processed', paymentIntentId: paymentIntent.id };
      }

      case 'payment_intent.canceled': {
        await pool.query(
          `UPDATE stripe_payment_intents SET status = $1, updated_at = NOW()
           WHERE stripe_payment_intent_id = $2 AND tenant_id = $3`,
          ['canceled', paymentIntent.id, tenantId]
        );

        return { event: event.type, status: 'processed', paymentIntentId: paymentIntent.id };
      }

      default:
        return { event: event.type, status: 'ignored' };
    }
  } catch (error) {
    console.error('[handleStripeWebhook] Error:', error);
    throw error;
  }
}

/**
 * Retrieves all stripe_payment_intents for a specific user within a tenant.
 * @param {string} tenantId - The tenant ID for multi-tenant isolation.
 * @param {string} userId - The user ID to retrieve payment intents for.
 * @param {object} [options] - Optional pagination options.
 * @param {number} [options.limit=20] - Number of records to return.
 * @param {number} [options.offset=0] - Number of records to skip.
 * @returns {Promise<object[]>} Array of stripe_payment_intents records.
 */
export async function getInvoicesForUser(tenantId, userId, options = {}) {
  try {
    const { limit = 20, offset = 0 } = options;

    const result = await pool.query(
      `SELECT spi.id, spi.order_id, spi.stripe_payment_intent_id, spi.amount, spi.amount_received, spi.currency, spi.status, spi.created_at, spi.updated_at
       FROM stripe_payment_intents spi
       WHERE spi.tenant_id = $1 AND spi.user_id = $2
       ORDER BY spi.created_at DESC
       LIMIT $3 OFFSET $4`,
      [tenantId, userId, limit, offset]
    );

    return result.rows;
  } catch (error) {
    console.error('[getInvoicesForUser] Error:', error);
    throw error;
  }
}

/**
 * Issues a refund for a paid payment intent and updates the stripe_payment_intents status.
 * @param {string} tenantId - The tenant ID for multi-tenant isolation.
 * @param {string} paymentIntentRecordId - The stripe_payment_intents record ID to refund.
 * @param {string} requestingUserId - The user requesting the refund (for authorization).
 * @param {number|null} [amountInCents=null] - Optional partial refund amount in cents. Full refund if null.
 * @returns {Promise<object>} The Stripe refund object and updated stripe_payment_intents record.
 */
export async function refundInvoice(tenantId, paymentIntentRecordId, requestingUserId, amountInCents = null) {
  try {
    const piResult = await pool.query(
      `SELECT id, stripe_payment_intent_id, amount, amount_received, status, order_id, user_id
       FROM stripe_payment_intents
       WHERE id = $1 AND tenant_id = $2`,
      [paymentIntentRecordId, tenantId]
    );

    if (piResult.rows.length === 0) {
      throw new Error(`Payment intent record not found for id=${paymentIntentRecordId} and tenantId=${tenantId}`);
    }

    const piRecord = piResult.rows[0];

    if (piRecord.status !== 'succeeded') {
      throw new Error(`Payment intent ${paymentIntentRecordId} is not in a succeeded state. Current status: ${piRecord.status}`);
    }

    const userResult = await pool.query(
      `SELECT user_id FROM stripe_customers WHERE user_id = $1 AND tenant_id = $2 LIMIT 1`,
      [requestingUserId, tenantId]
    );

    const isOwner = piRecord.user_id === requestingUserId;
    const userExists = userResult.rows.length > 0;

    if (!userExists && !isOwner) {
      throw new Error(`User ${requestingUserId} is not authorized to refund payment intent ${paymentIntentRecordId}`);
    }

    const refundParams = {
      payment_intent: piRecord.stripe_payment_intent_id,
      metadata: {
        tenant_id: tenantId,
        payment_intent_record_id: paymentIntentRecordId,
        requested_by: requestingUserId,
      },
    };

    if (amountInCents !== null) {
      refundParams.amount = amountInCents;
    }

    const refund = await stripe.refunds.create(refundParams);

    const effectiveAmount = piRecord.amount_received || piRecord.amount;
    const newStatus = amountInCents !== null && amountInCents < effectiveAmount ? 'partially_refunded' : 'refunded';

    const updatedPiResult = await pool.query(
      `UPDATE stripe_payment_intents SET status = $1, updated_at = NOW()
       WHERE id = $2 AND tenant_id = $3
       RETURNING *`,
      [newStatus, paymentIntentRecordId, tenantId]
    );

    return {
      refund,
      record: updatedPiResult.rows[0],
    };
  } catch (error) {
    console.error('[refundInvoice] Error:', error);
    throw error;
  }
}

/**
 * Retrieves revenue summary for a tenant within a date range.
 * @param {string} tenantId - The tenant ID for multi-tenant isolation.
 * @param {string} startDate - The start date in ISO format (e.g., '2024-01-01').
 * @param {string} endDate - The end date in ISO format (e.g., '2024-12-31').
 * @returns {Promise<object>} Revenue summary including total, count, and breakdown by status.
 */
export async function getRevenueSummary(tenantId, startDate, endDate) {
  try {
    const summaryResult = await pool.query(
      `SELECT
         SUM(CASE WHEN status = 'succeeded' THEN amount_received ELSE 0 END) AS total_revenue,
         SUM(CASE WHEN status = 'refunded' THEN amount_received ELSE 0 END) AS total_refunded,
         SUM(CASE WHEN status = 'partially_refunded' THEN amount_received ELSE 0 END) AS total_partially_refunded,
         COUNT(*) FILTER (WHERE status = 'succeeded') AS paid_count,
         COUNT(*) FILTER (WHERE status = 'refunded') AS refunded_count,
         COUNT(*) FILTER (WHERE status = 'requires_payment_method') AS failed_count,
         COUNT(*) FILTER (WHERE status = 'requires_confirmation') AS pending_count,
         COUNT(*) AS total_count
       FROM stripe_payment_intents
       WHERE tenant_id = $1
         AND created_at >= $2
         AND created_at <= $3`,
      [tenantId, startDate, endDate]
    );

    const dailyBreakdownResult = await pool.query(
      `SELECT
         DATE_TRUNC('day', created_at) AS day,
         SUM(CASE WHEN status = 'succeeded' THEN amount_received ELSE 0 END) AS daily_revenue,
         COUNT(*) FILTER (WHERE status = 'succeeded') AS daily_paid_count
       FROM stripe_payment_intents
       WHERE tenant_id = $1
         AND created_at >= $2
         AND created_at <= $3
       GROUP BY DATE_TRUNC('day', created_at)
       ORDER BY day ASC`,
      [tenantId, startDate, endDate]
    );

    return {
      summary: summaryResult.rows[0],
      dailyBreakdown: dailyBreakdownResult.rows,
    };
  } catch (error) {
    console.error('[getRevenueSummary] Error:', error);
    throw error;
  }
}