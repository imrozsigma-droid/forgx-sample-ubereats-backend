-- LLM Integration Migration
-- Creates tables for LLM integration with multi-tenant support

-- ============================================================
-- llm_providers table
-- ============================================================
CREATE TABLE IF NOT EXISTS llm_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    name VARCHAR(255) NOT NULL,
    provider_type VARCHAR(100) NOT NULL,
    api_key_encrypted TEXT,
    api_base_url TEXT,
    model_name VARCHAR(255),
    max_tokens INTEGER DEFAULT 4096,
    temperature NUMERIC(3,2) DEFAULT 0.7,
    is_active BOOLEAN DEFAULT TRUE,
    config JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE llm_providers ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_llm_providers_tenant_id ON llm_providers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_llm_providers_provider_type ON llm_providers(tenant_id, provider_type);
CREATE INDEX IF NOT EXISTS idx_llm_providers_is_active ON llm_providers(tenant_id, is_active);

-- ============================================================
-- llm_conversations table
-- ============================================================
CREATE TABLE IF NOT EXISTS llm_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    user_id UUID NOT NULL,
    provider_id UUID REFERENCES llm_providers(id) ON DELETE SET NULL,
    entity_type VARCHAR(100),
    entity_id UUID,
    title VARCHAR(500),
    status VARCHAR(50) DEFAULT 'active',
    context JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    total_tokens_used INTEGER DEFAULT 0,
    message_count INTEGER DEFAULT 0,
    last_message_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE llm_conversations ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_llm_conversations_tenant_id ON llm_conversations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_llm_conversations_user_id ON llm_conversations(tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_llm_conversations_entity ON llm_conversations(tenant_id, entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_llm_conversations_status ON llm_conversations(tenant_id, status);

-- ============================================================
-- llm_messages table
-- ============================================================
CREATE TABLE IF NOT EXISTS llm_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    conversation_id UUID NOT NULL REFERENCES llm_conversations(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL,
    content TEXT NOT NULL,
    tokens_used INTEGER DEFAULT 0,
    prompt_tokens INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    model_used VARCHAR(255),
    finish_reason VARCHAR(100),
    latency_ms INTEGER,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE llm_messages ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_llm_messages_tenant_id ON llm_messages(tenant_id);
CREATE INDEX IF NOT EXISTS idx_llm_messages_conversation_id ON llm_messages(tenant_id, conversation_id);
CREATE INDEX IF NOT EXISTS idx_llm_messages_role ON llm_messages(tenant_id, role);
CREATE INDEX IF NOT EXISTS idx_llm_messages_created_at ON llm_messages(tenant_id, created_at);

-- ============================================================
-- llm_prompts table
-- ============================================================
CREATE TABLE IF NOT EXISTS llm_prompts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL,
    description TEXT,
    prompt_template TEXT NOT NULL,
    system_prompt TEXT,
    entity_type VARCHAR(100),
    variables JSONB DEFAULT '[]',
    model_config JSONB DEFAULT '{}',
    version INTEGER DEFAULT 1,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE llm_prompts ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS idx_llm_prompts_tenant_slug ON llm_prompts(tenant_id, slug, version);
CREATE INDEX IF NOT EXISTS idx_llm_prompts_tenant_id ON llm_prompts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_llm_prompts_entity_type ON llm_prompts(tenant_id, entity_type);
CREATE INDEX IF NOT EXISTS idx_llm_prompts_is_active ON llm_prompts(tenant_id, is_active);

-- ============================================================
-- llm_usage_logs table
-- ============================================================
CREATE TABLE IF NOT EXISTS llm_usage_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    user_id UUID,
    provider_id UUID REFERENCES llm_providers(id) ON DELETE SET NULL,
    conversation_id UUID REFERENCES llm_conversations(id) ON DELETE SET NULL,
    message_id UUID REFERENCES llm_messages(id) ON DELETE SET NULL,
    prompt_id UUID REFERENCES llm_prompts(id) ON DELETE SET NULL,
    entity_type VARCHAR(100),
    entity_id UUID,
    operation_type VARCHAR(100) NOT NULL,
    model_used VARCHAR(255),
    prompt_tokens INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    total_tokens INTEGER DEFAULT 0,
    estimated_cost NUMERIC(10,6) DEFAULT 0,
    latency_ms INTEGER,
    status VARCHAR(50) DEFAULT 'success',
    error_message TEXT,
    request_metadata JSONB DEFAULT '{}',
    response_metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE llm_usage_logs ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_llm_usage_logs_tenant_id ON llm_usage_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_llm_usage_logs_user_id ON llm_usage_logs(tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_llm_usage_logs_provider_id ON llm_usage_logs(tenant_id, provider_id);
CREATE INDEX IF NOT EXISTS idx_llm_usage_logs_entity ON llm_usage_logs(tenant_id, entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_llm_usage_logs_operation_type ON llm_usage_logs(tenant_id, operation_type);
CREATE INDEX IF NOT EXISTS idx_llm_usage_logs_created_at ON llm_usage_logs(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_llm_usage_logs_status ON llm_usage_logs(tenant_id, status);

-- ============================================================
-- llm_embeddings table
-- ============================================================
CREATE TABLE IF NOT EXISTS llm_embeddings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id UUID NOT NULL,
    content_hash VARCHAR(64),
    embedding_model VARCHAR(255),
    embedding_vector JSONB,
    content_text TEXT,
    metadata JSONB DEFAULT '{}',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE llm_embeddings ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_llm_embeddings_tenant_id ON llm_embeddings(tenant_id);
CREATE INDEX IF NOT EXISTS idx_llm_embeddings_entity ON llm_embeddings(tenant_id, entity_type, entity_id);