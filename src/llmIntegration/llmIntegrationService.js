import { pool } from '../db/pg.js';
import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/**
 * Retrieves conversation history for a given conversation from the database.
 * @param {string} tenantId - The tenant identifier.
 * @param {string} conversationId - The conversation identifier.
 * @returns {Promise<Array>} Array of message objects with role and content.
 */
export async function getConversationHistory(tenantId, conversationId) {
  try {
    const result = await pool.query(
      `SELECT m.role, m.content, m.created_at
       FROM llm_messages m
       JOIN llm_conversations c ON c.id = m.conversation_id AND c.tenant_id = $1
       WHERE m.tenant_id = $1 AND m.conversation_id = $2
       ORDER BY m.created_at ASC`,
      [tenantId, conversationId]
    );
    return result.rows;
  } catch (error) {
    console.error('[LLM Service] Error fetching conversation history:', error);
    throw new Error('Failed to retrieve conversation history');
  }
}

/**
 * Saves a message to the conversation history in the database.
 * @param {string} tenantId - The tenant identifier.
 * @param {string} conversationId - The conversation identifier.
 * @param {string} role - The role of the message sender ('user' or 'assistant').
 * @param {string} content - The message content.
 * @param {Object} [extras={}] - Optional extra fields like tokens_used, model_used, etc.
 * @returns {Promise<Object>} The saved message record.
 */
export async function saveConversationMessage(tenantId, conversationId, role, content, extras = {}) {
  try {
    const {
      tokensUsed = 0,
      promptTokens = 0,
      completionTokens = 0,
      modelUsed = null,
      finishReason = null,
      latencyMs = null,
    } = extras;

    const result = await pool.query(
      `INSERT INTO llm_messages (
         tenant_id, conversation_id, role, content,
         tokens_used, prompt_tokens, completion_tokens,
         model_used, finish_reason, latency_ms, created_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())
       RETURNING id, tenant_id, conversation_id, role, content,
                 tokens_used, prompt_tokens, completion_tokens,
                 model_used, finish_reason, latency_ms, created_at`,
      [
        tenantId,
        conversationId,
        role,
        content,
        tokensUsed,
        promptTokens,
        completionTokens,
        modelUsed,
        finishReason,
        latencyMs,
      ]
    );

    // Update conversation message_count and last_message_at
    await pool.query(
      `UPDATE llm_conversations
       SET message_count = message_count + 1,
           last_message_at = NOW(),
           updated_at = NOW()
       WHERE tenant_id = $1 AND id = $2`,
      [tenantId, conversationId]
    );

    return result.rows[0];
  } catch (error) {
    console.error('[LLM Service] Error saving conversation message:', error);
    throw new Error('Failed to save conversation message');
  }
}

/**
 * Ensures a conversation record exists, creating one if needed.
 * @param {string} tenantId - The tenant identifier.
 * @param {string} userId - The user identifier.
 * @param {string} conversationId - The conversation identifier (optional, creates new if null).
 * @param {Object} [options={}] - Optional conversation metadata.
 * @returns {Promise<Object>} The conversation record.
 */
export async function ensureConversation(tenantId, userId, conversationId = null, options = {}) {
  try {
    if (conversationId) {
      const existing = await pool.query(
        `SELECT id, tenant_id, user_id, provider_id, entity_type, entity_id,
                title, status, context, metadata, total_tokens_used,
                message_count, last_message_at, created_at, updated_at
         FROM llm_conversations
         WHERE tenant_id = $1 AND id = $2 AND user_id = $3`,
        [tenantId, conversationId, userId]
      );
      if (existing.rows.length > 0) {
        return existing.rows[0];
      }
    }

    const { providerId = null, entityType = null, entityId = null, title = null } = options;

    const result = await pool.query(
      `INSERT INTO llm_conversations (
         tenant_id, user_id, provider_id, entity_type, entity_id,
         title, status, context, metadata, total_tokens_used,
         message_count, created_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'active', '{}', '{}', 0, 0, NOW(), NOW())
       RETURNING id, tenant_id, user_id, provider_id, entity_type, entity_id,
                 title, status, context, metadata, total_tokens_used,
                 message_count, last_message_at, created_at, updated_at`,
      [tenantId, userId, providerId, entityType, entityId, title]
    );
    return result.rows[0];
  } catch (error) {
    console.error('[LLM Service] Error ensuring conversation:', error);
    throw new Error('Failed to ensure conversation record');
  }
}

/**
 * Sends a message to the LLM and returns the response, persisting both the user message and assistant reply.
 * @param {string} tenantId - The tenant identifier.
 * @param {string} conversationId - The conversation identifier.
 * @param {string} userId - The user identifier.
 * @param {string} userMessage - The user's input message.
 * @param {Object} [options={}] - Optional configuration for the LLM call.
 * @param {string} [options.model='gpt-4o'] - The OpenAI model to use.
 * @param {number} [options.maxTokens=1024] - Maximum tokens for the response.
 * @param {string} [options.systemPrompt] - Optional system prompt override.
 * @returns {Promise<Object>} Object containing the assistant's reply and usage metadata.
 */
export async function sendMessageToLLM(tenantId, conversationId, userId, userMessage, options = {}) {
  try {
    const {
      model = 'gpt-4o',
      maxTokens = 1024,
      systemPrompt = 'You are a helpful assistant for a food delivery platform. You help customers with orders, deliveries, menus, payments, and general inquiries.',
    } = options;

    // Ensure conversation exists
    const conversation = await ensureConversation(tenantId, userId, conversationId);
    const activeConversationId = conversation.id;

    const history = await getConversationHistory(tenantId, activeConversationId);

    const messages = [
      { role: 'system', content: systemPrompt },
      ...history.map((msg) => ({ role: msg.role, content: msg.content })),
      { role: 'user', content: userMessage },
    ];

    const startTime = Date.now();

    // File is truncated - saveConversationMessage call is incomplete
    await saveConversationMessage(tenantId, activeConversationId, 'user', userMessage);

    const completion = await openai.chat.completions.create({
      model,
      messages,
      max_tokens: maxTokens,
    });

    const latencyMs = Date.now() - startTime;
    const assistantReply = completion.choices[0]?.message?.content || '';
    const usage = completion.usage;
    const finishReason = completion.choices[0]?.finish_reason || null;

    await saveConversationMessage(tenantId,