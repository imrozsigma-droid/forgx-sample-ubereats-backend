-- Migration: websockets feature
-- Created at: 2024-01-01 00:00:00

-- Enable pgcrypto extension if not exists
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- Table: websocket_connections
-- Tracks active WebSocket connections per tenant
-- ============================================================
CREATE TABLE IF NOT EXISTS websocket_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    user_id UUID NOT NULL,
    socket_id VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'user',
    email VARCHAR(255),
    ip_address VARCHAR(45),
    user_agent TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'connected',
    connected_at TIMESTAMP DEFAULT NOW(),
    disconnected_at TIMESTAMP,
    last_ping_at TIMESTAMP DEFAULT NOW(),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE websocket_connections ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_websocket_connections_tenant_id
    ON websocket_connections (tenant_id);

CREATE INDEX IF NOT EXISTS idx_websocket_connections_user_id
    ON websocket_connections (tenant_id, user_id);

CREATE INDEX IF NOT EXISTS idx_websocket_connections_socket_id
    ON websocket_connections (tenant_id, socket_id);

CREATE INDEX IF NOT EXISTS idx_websocket_connections_status
    ON websocket_connections (tenant_id, status);

-- ============================================================
-- Table: websocket_rooms
-- Tracks rooms/channels that users can join
-- ============================================================
CREATE TABLE IF NOT EXISTS websocket_rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    name VARCHAR(255) NOT NULL,
    room_type VARCHAR(100) NOT NULL DEFAULT 'general',
    entity_type VARCHAR(100),
    entity_id UUID,
    description TEXT,
    is_private BOOLEAN DEFAULT FALSE,
    max_connections INTEGER DEFAULT 1000,
    metadata JSONB DEFAULT '{}',
    created_by UUID,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE websocket_rooms ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_websocket_rooms_tenant_id
    ON websocket_rooms (tenant_id);

CREATE INDEX IF NOT EXISTS idx_websocket_rooms_entity
    ON websocket_rooms (tenant_id, entity_type, entity_id);

CREATE INDEX IF NOT EXISTS idx_websocket_rooms_name
    ON websocket_rooms (tenant_id, name);

CREATE UNIQUE INDEX IF NOT EXISTS idx_websocket_rooms_unique_name
    ON websocket_rooms (tenant_id, name, entity_type, entity_id)
    WHERE entity_id IS NOT NULL;

-- ============================================================
-- Table: websocket_room_members
-- Tracks which connections are in which rooms
-- ============================================================
CREATE TABLE IF NOT EXISTS websocket_room_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    room_id UUID NOT NULL REFERENCES websocket_rooms(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES websocket_connections(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    joined_at TIMESTAMP DEFAULT NOW(),
    left_at TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE websocket_room_members ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_websocket_room_members_tenant_id
    ON websocket_room_members (tenant_id);

CREATE INDEX IF NOT EXISTS idx_websocket_room_members_room_id
    ON websocket_room_members (tenant_id, room_id);

CREATE INDEX IF NOT EXISTS idx_websocket_room_members_connection_id
    ON websocket_room_members (tenant_id, connection_id);

CREATE INDEX IF NOT EXISTS idx_websocket_room_members_user_id
    ON websocket_room_members (tenant_id, user_id);

CREATE INDEX IF NOT EXISTS idx_websocket_room_members_active
    ON websocket_room_members (tenant_id, room_id, is_active);

-- ============================================================
-- Table: websocket_messages
-- Stores messages sent over WebSocket connections
-- ============================================================
CREATE TABLE IF NOT EXISTS websocket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    room_id UUID REFERENCES websocket_rooms(id) ON DELETE SET NULL,
    sender_connection_id UUID REFERENCES websocket_connections(id) ON DELETE SET NULL,
    sender_user_id UUID,
    recipient_user_id UUID,
    recipient_connection_id UUID,
    event_type VARCHAR(100) NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}',
    entity_type VARCHAR(100),
    entity_id UUID,
    is_broadcast BOOLEAN DEFAULT FALSE,
    is_delivered BOOLEAN DEFAULT FALSE,
    delivered_at TIMESTAMP,
    error_message TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE websocket_messages ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_websocket_messages_tenant_id
    ON websocket_messages (tenant_id);

CREATE INDEX IF NOT EXISTS idx_websocket_messages_room_id
    ON websocket_messages (tenant_id, room_id);

CREATE INDEX IF NOT EXISTS idx_websocket_messages_sender
    ON websocket_messages (tenant_id, sender_user_id);

CREATE INDEX IF NOT EXISTS idx_websocket_messages_recipient
    ON websocket_messages (tenant_id, recipient_user_id);

CREATE INDEX IF NOT EXISTS idx_websocket_messages_event_type
    ON websocket_messages (tenant_id, event_type);

CREATE INDEX IF NOT EXISTS idx_websocket_messages_entity
    ON websocket_messages (tenant_id, entity_type, entity_id);

CREATE INDEX IF NOT EXISTS idx_websocket_messages_created_at
    ON websocket_messages (tenant_id, created_at DESC);

-- ============================================================
-- Table: websocket_subscriptions
-- Tracks what events/entities a connection is subscribed to
-- ============================================================
CREATE TABLE IF NOT EXISTS websocket_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    connection_id UUID NOT NULL REFERENCES websocket_connections(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100),
    entity_id UUID,
    filter_criteria JSONB DEFAULT '{}',
    is_active BOOLEAN DEFAULT TRUE,
    subscribed_at TIMESTAMP DEFAULT NOW(),
    unsubscribed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE websocket_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_websocket_subscriptions_tenant_id
    ON websocket_subscriptions (tenant_id);

CREATE INDEX IF NOT EXISTS idx_websocket_subscriptions_connection_id
    ON websocket_subscriptions (tenant_id, connection_id);

CREATE INDEX IF NOT EXISTS idx_websocket_subscriptions_user_id
    ON websocket_subscriptions (tenant_id, user_id);

CREATE INDEX IF NOT EXISTS idx_websocket_subscriptions_event_type
    ON websocket_subscriptions (tenant_id, event_type, is_active);

CREATE INDEX IF NOT EXISTS idx_websocket_subscriptions_entity
    ON websocket_subscriptions (tenant_id, entity_type, entity_id, is_active);

-- ============================================================
-- Table: websocket_presence
-- Tracks real-time presence/status of users
-- ============================================================
CREATE TABLE IF NOT EXISTS websocket_presence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    user_id UUID NOT NULL,
    connection_id UUID REFERENCES websocket_connections(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL DEFAULT 'online',
    last_seen_at TIMESTAMP DEFAULT NOW(),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE websocket_presence ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_websocket_presence_tenant_id
    ON websocket_presence (tenant_id);

CREATE INDEX IF NOT EXISTS idx_websocket_presence_user_id
    ON websocket_presence (tenant_id, user_id);

CREATE INDEX IF NOT EXISTS idx_websocket_presence_status
    ON websocket_presence (tenant_id, status);
