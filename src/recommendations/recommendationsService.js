import { pool } from '../db/pg.js';

/**
 * Get personalized menu item recommendations for a customer based on order history
 * @param {string} tenantId - The tenant identifier
 * @param {string} userId - The user/customer identifier
 * @param {number} limit - Maximum number of recommendations to return
 * @returns {Promise<Array>} Array of recommended menu items
 */
export async function getPersonalizedRecommendations(tenantId, userId, limit = 10) {
  try {
    const result = await pool.query(
      `SELECT
        r.id,
        r.entity_id,
        r.entity_type,
        r.recommendation_type,
        r.score,
        r.rank,
        r.reason,
        r.metadata,
        r.is_active,
        r.expires_at,
        r.created_at
      FROM recommendations r
      WHERE r.tenant_id = $1
        AND r.user_id = $2
        AND r.recommendation_type = 'personalized'
        AND r.entity_type = 'menu'
        AND r.is_active = true
        AND r.is_dismissed = false
        AND (r.expires_at IS NULL OR r.expires_at > NOW())
      ORDER BY r.score DESC, r.rank ASC
      LIMIT $3`,
      [tenantId, userId, limit]
    );
    return result.rows;
  } catch (error) {
    console.error('Error fetching personalized recommendations:', error);
    throw error;
  }
}

/**
 * Get trending menu items across all restaurants for a tenant
 * @param {string} tenantId - The tenant identifier
 * @param {number} days - Number of days to look back for trending data
 * @param {number} limit - Maximum number of trending items to return
 * @returns {Promise<Array>} Array of trending menu items
 */
export async function getTrendingItems(tenantId, days = 7, limit = 10) {
  try {
    const result = await pool.query(
      `SELECT
        r.id,
        r.entity_id,
        r.entity_type,
        r.recommendation_type,
        r.score,
        r.rank,
        r.reason,
        r.metadata,
        r.is_active,
        r.expires_at,
        r.created_at,
        COUNT(ri.id) AS interaction_count
      FROM recommendations r
      LEFT JOIN recommendation_feedback ri
        ON ri.recommendation_id = r.id
        AND ri.tenant_id = $1
      WHERE r.tenant_id = $1
        AND r.recommendation_type = 'trending'
        AND r.entity_type = 'menu'
        AND r.is_active = true
        AND r.is_dismissed = false
        AND (r.expires_at IS NULL OR r.expires_at > NOW())
      GROUP BY r.id, r.entity_id, r.entity_type, r.recommendation_type, r.score, r.rank, r.reason, r.metadata, r.is_active, r.expires_at, r.created_at
      ORDER BY interaction_count DESC, r.score DESC NULLS LAST
      LIMIT $3`,
      [tenantId, days, limit]
    );
    return result.rows;
  } catch (error) {
    console.error('Error fetching trending items:', error);
    throw error;
  }
}

/**
 * Get restaurant recommendations based on user preferences and order history
 * @param {string} tenantId - The tenant identifier
 * @param {string} userId - The user/customer identifier
 * @param {number} limit - Maximum number of restaurant recommendations to return
 * @returns {Promise<Array>} Array of recommended restaurants
 */
export async function getRestaurantRecommendations(tenantId, userId, limit = 5) {
  try {
    const result = await pool.query(
      `WITH user_interactions AS (
        SELECT
          ri.entity_id,
          COUNT(*) AS interaction_count
        FROM recommendation_interactions ri
        WHERE ri.tenant_id = $1
          AND ri.user_id = $2
          AND ri.entity_type = 'restaurant'
        GROUP BY ri.entity_id
      ),
      restaurant_scores AS (
        SELECT
          r.id,
          r.entity_id,
          r.entity_type,
          r.recommendation_type,
          r.score,
          r.rank,
          r.reason,
          r.metadata,
          r.is_active,
          r.expires_at,
          r.created_at,
          COALESCE(ui.interaction_count, 0) AS user_interaction_count
        FROM recommendations r
        LEFT JOIN user_interactions ui ON ui.entity_id = r.entity_id
        WHERE r.tenant_id = $1
          AND r.user_id = $2
          AND r.recommendation_type IN ('personalized', 'trending', 'top_rated')
          AND r.entity_type = 'restaurant'
          AND r.is_active = true
          AND r.is_dismissed = false
          AND (r.expires_at IS NULL OR r.expires_at > NOW())
      )
      SELECT *
      FROM restaurant_scores
      ORDER BY user_interaction_count DESC, score DESC NULLS LAST
      LIMIT $3`,
      [tenantId, userId, limit]
    );
    return result.rows;
  } catch (error) {
    console.error('Error fetching restaurant recommendations:', error);
    throw error;
  }
}

/**
 * Save a user recommendation interaction (click, view, order) for improving future recommendations
 * @param {string} tenantId - The tenant identifier
 * @param {string} userId - The user/customer identifier
 * @param {string} entityId - The entity identifier
 * @param {string} interactionType - Type of interaction: 'view', 'click', 'purchase', 'add_to_cart', 'favorite', 'share', 'review', 'reorder'
 * @returns {Promise<Object>} The saved interaction record
 */
export async function saveRecommendationInteraction(tenantId, userId, entityId, interactionType) {
  try {
    const result = await pool.query(
      `INSERT INTO recommendation_interactions
        (tenant_id, user_id, entity_type, entity_id, interaction_type, interaction_weight, interacted_at, created_at, updated_at)
       VALUES ($1, $2, 'menu', $3, $4, 1.0, NOW(), NOW(), NOW())
       RETURNING *`,
      [tenantId, userId, entityId, interactionType]
    );
    return result.rows[0];
  } catch (error) {
    console.error('Error saving recommendation interaction:', error);
    throw error;
  }
}

/**
 * Get similar menu items based on category and restaurant for a given item
 * @param {string} tenantId - The tenant identifier
 * @param {string} entityId - The reference entity identifier
 * @param {number} limit - Maximum number of similar items to return
 * @returns {Promise<Array>} Array of similar recommendations
 */
export async function getSimilarMenuItems(tenantId, entityId, limit = 6) {
  try {
    const referenceResult = await pool.query(
      `SELECT r.id, r.entity_id, r.entity_type, r.score, r.metadata
       FROM recommendations r
       WHERE r.entity_id = $1
         AND r.tenant_id = $2
         AND r.entity_type = 'menu'
         AND r.is_active = true
       LIMIT 1`,
      [entityId, tenantId]
    );

    if (referenceResult.rows.length === 0) {
      return [];
    }

    const result = await pool.query(
      `SELECT
        r.id,
        r.entity_id,
        r.entity_type,
        r.recommendation_type,
        r.score,
        r.rank,
        r.reason,
        r.metadata,
        r.is_active,
        r.expires_at,
        r.created_at,
        COUNT(ri.id) AS interaction_count
      FROM recommendations r
      LEFT JOIN recommendation_interactions ri
        ON ri.entity_id = r.entity_id
        AND ri.entity_type = r.entity_type
        AND ri.tenant_id = $1
      WHERE r.tenant_id = $1
        AND r.entity_id != $2
        AND r.entity_type = 'menu'
        AND r.recommendation_type = 'similar'
        AND r.is_active = true
        AND r.is_dismissed = false
        AND (r.expires_at IS NULL OR r.expires_at > NOW())
      GROUP BY r.id, r.entity_id, r.entity_type, r.recommendation_type, r.score, r.rank, r.reason, r.metadata, r.is_active, r.expires_at, r.created_at
      ORDER BY r.score DESC, interaction_count DESC
      LIMIT $3`,
      [tenantId, entityId, limit]
    );
    return result.rows;
  } catch (error) {
    console.error('Error fetching similar menu items:', error);
    throw error;
  }
}

/**
 * Get recommendation analytics summary for admin dashboard
 * @param {string} tenantId - The tenant identifier
 * @param {number} days - Number of days to include in analytics
 * @returns {Promise<Object>} Analytics summary
 */
export async function getRecommendationAnalytics(tenantId, days = 30) {
  try {
    const result = await pool.query(
      `SELECT
        COUNT(DISTINCT r.id) AS total_recommendations,
        COUNT(DISTINCT r.user_id) AS unique_users,
        COUNT(DISTINCT ri.id) AS total_interactions,
        AVG(r.score) AS avg_score
      FROM recommendations r
      LEFT JOIN recommendation_interactions ri
        ON ri.entity_id = r.entity_id
        AND ri.entity_type = r.entity_type
        AND ri.tenant_id = $1
        AND ri.interacted_at >= NOW() - ($2 || ' days')::INTERVAL
      WHERE r.tenant_id = $1
        AND r.created_at >= NOW() - ($2 || ' days')::INTERVAL`,
      [tenantId, days]
    );
    return result.rows[0];
  } catch (error) {
    console.error('Error fetching recommendation analytics:', error);
    throw error;
  }
}