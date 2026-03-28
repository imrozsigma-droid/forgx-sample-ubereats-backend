-- Migration: Create recommendations tables
-- Feature: recommendations
-- Entities: customer, delivery, driver, menu, notification, order, payment, restaurant, revenue

-- Enable pgcrypto for UUID generation if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- TABLE: recommendations
-- ============================================================
CREATE TABLE IF NOT EXISTS recommendations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    user_id UUID NOT NULL,
    entity_type VARCHAR(50) NOT NULL CHECK (entity_type IN ('menu', 'restaurant', 'driver', 'delivery', 'order', 'payment', 'revenue', 'customer')),
    entity_id UUID NOT NULL,
    recommendation_type VARCHAR(50) NOT NULL CHECK (recommendation_type IN ('personalized', 'trending', 'similar', 'upsell', 'cross_sell', 'reorder', 'new_arrival', 'top_rated')),
    score NUMERIC(5, 4) NOT NULL DEFAULT 0.0 CHECK (score >= 0 AND score <= 1),
    rank INTEGER NOT NULL DEFAULT 1,
    reason TEXT,
    metadata JSONB DEFAULT '{}',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_dismissed BOOLEAN NOT NULL DEFAULT FALSE,
    dismissed_at TIMESTAMP,
    clicked_at TIMESTAMP,
    converted_at TIMESTAMP,
    expires_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE recommendations ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_recommendations_tenant_id ON recommendations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_recommendations_user_id ON recommendations(tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_recommendations_entity ON recommendations(tenant_id, entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_recommendations_type ON recommendations(tenant_id, recommendation_type);
CREATE INDEX IF NOT EXISTS idx_recommendations_score ON recommendations(tenant_id, score DESC);
CREATE INDEX IF NOT EXISTS idx_recommendations_active ON recommendations(tenant_id, is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_recommendations_expires_at ON recommendations(tenant_id, expires_at);

-- ============================================================
-- TABLE: recommendation_models
-- ============================================================
CREATE TABLE IF NOT EXISTS recommendation_models (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    name VARCHAR(255) NOT NULL,
    model_type VARCHAR(50) NOT NULL CHECK (model_type IN ('collaborative_filtering', 'content_based', 'hybrid', 'rule_based', 'popularity_based')),
    entity_type VARCHAR(50) NOT NULL CHECK (entity_type IN ('menu', 'restaurant', 'driver', 'delivery', 'order', 'payment', 'revenue', 'customer')),
    version VARCHAR(50) NOT NULL DEFAULT '1.0.0',
    parameters JSONB DEFAULT '{}',
    metrics JSONB DEFAULT '{}',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_trained_at TIMESTAMP,
    next_training_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE recommendation_models ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_recommendation_models_tenant_id ON recommendation_models(tenant_id);
CREATE INDEX IF NOT EXISTS idx_recommendation_models_entity_type ON recommendation_models(tenant_id, entity_type);
CREATE INDEX IF NOT EXISTS idx_recommendation_models_active ON recommendation_models(tenant_id, is_active) WHERE is_active = TRUE;

-- ============================================================
-- TABLE: recommendation_rules
-- ============================================================
CREATE TABLE IF NOT EXISTS recommendation_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    entity_type VARCHAR(50) NOT NULL CHECK (entity_type IN ('menu', 'restaurant', 'driver', 'delivery', 'order', 'payment', 'revenue', 'customer')),
    rule_type VARCHAR(50) NOT NULL CHECK (rule_type IN ('inclusion', 'exclusion', 'boost', 'bury', 'filter')),
    conditions JSONB NOT NULL DEFAULT '{}',
    actions JSONB NOT NULL DEFAULT '{}',
    priority INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    valid_from TIMESTAMP,
    valid_until TIMESTAMP,
    created_by UUID NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE recommendation_rules ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_recommendation_rules_tenant_id ON recommendation_rules(tenant_id);
CREATE INDEX IF NOT EXISTS idx_recommendation_rules_entity_type ON recommendation_rules(tenant_id, entity_type);
CREATE INDEX IF NOT EXISTS idx_recommendation_rules_active ON recommendation_rules(tenant_id, is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_recommendation_rules_priority ON recommendation_rules(tenant_id, priority DESC);

-- ============================================================
-- TABLE: recommendation_feedback
-- ============================================================
CREATE TABLE IF NOT EXISTS recommendation_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    recommendation_id UUID NOT NULL,
    user_id UUID NOT NULL,
    feedback_type VARCHAR(50) NOT NULL CHECK (feedback_type IN ('click', 'conversion', 'dismiss', 'like', 'dislike', 'share')),
    feedback_value NUMERIC(3, 2),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE recommendation_feedback ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_recommendation_feedback_tenant_id ON recommendation_feedback(tenant_id);
CREATE INDEX IF NOT EXISTS idx_recommendation_feedback_recommendation_id ON recommendation_feedback(recommendation_id);
CREATE INDEX IF NOT EXISTS idx_recommendation_feedback_user_id ON recommendation_feedback(tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_recommendation_feedback_type ON recommendation_feedback(tenant_id, feedback_type);
