# Generated Backend — Authentication Guide

> How authentication, authorization, and multi-tenancy work.

## Table of Contents

- [Overview](#overview)
- [Request Headers](#request-headers)
- [JWT Authentication](#jwt-authentication)
- [Roles & Permissions](#roles--permissions)
- [Multi-Tenancy](#multi-tenancy)
- [Row-Level Security](#row-level-security)
- [SDK Authentication](#sdk-authentication)
- [Security Best Practices](#security-best-practices)

---

## Overview

Generated Backend uses a layered authentication model:

```
Request → Header Validation → JWT Verification → Tenant Isolation → Role Check → RLS Policy → Response
```

Every request must include:

1. **Tenant ID** — identifies which tenant's data to access
2. **User ID** — identifies who is making the request
3. **User Role** — determines what actions are allowed

## Request Headers

| Header | Required | Type | Description |
|--------|----------|------|------------|
| `X-Tenant-Id` | Yes | UUID | Tenant identifier |
| `X-User-Id` | Yes | UUID | Current user identifier |
| `X-User-Role` | Yes | string | User's role |
| `Authorization` | Optional | string | `Bearer <JWT token>` |
| `Content-Type` | For POST/PUT | string | `application/json` |

### Example Request

```bash
curl http://localhost:3000/api/customer \
  -H 'X-Tenant-Id: 550e8400-e29b-41d4-a716-446655440000' \
  -H 'X-User-Id: 6ba7b810-9dad-11d1-80b4-00c04fd430c8' \
  -H 'X-User-Role: admin' \
  -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9...'
```

### Missing Headers Response

```json
{
  "error": "UNAUTHORIZED",
  "message": "Missing required header: X-Tenant-Id"
}
```

## JWT Authentication

### Token Structure

```json
{
  "sub": "user-uuid",
  "tenant_id": "tenant-uuid",
  "role": "admin",
  "iat": 1705312200,
  "exp": 1705398600
}
```

### Token Generation

```typescript
import jwt from 'jsonwebtoken';

const token = jwt.sign(
  {
    sub: userId,
    tenant_id: tenantId,
    role: userRole,
  },
  process.env.JWT_SECRET,
  { expiresIn: process.env.JWT_EXPIRES_IN || '24h' },
);
```

### Token Validation

When `Authorization: Bearer <token>` is provided, the server:

1. Decodes and validates the JWT signature
2. Checks expiration
3. Extracts `sub`, `tenant_id`, and `role`
4. Overrides `X-User-Id`, `X-Tenant-Id`, and `X-User-Role` headers with token values

If no `Authorization` header is present, the server uses the `X-` headers directly.

## Roles & Permissions

### Available Roles

| Role | Description |
|------|------------|
| `admin` | Full access to all operations |

### Role Hierarchy

```
admin > member > viewer
  │        │        │
  │        │        └── Read only
  │        └── Create, read, update own
  └── Full CRUD + delete + transitions
```

### Permission Matrix

#### Customer

| Action | admin |
|--------|:-----:|
| create | ✅ |
| read | ✅ |
| update | ✅ |
| delete | ✅ |

#### Delivery

| Action | admin |
|--------|:-----:|
| create | ✅ |
| read | ✅ |
| update | ✅ |
| delete | ✅ |

#### Driver

| Action | admin |
|--------|:-----:|
| create | ✅ |
| read | ✅ |
| update | ✅ |
| delete | ✅ |

#### Menu

| Action | admin |
|--------|:-----:|
| create | ✅ |
| read | ✅ |
| update | ✅ |
| delete | ✅ |

#### Notification

| Action | admin |
|--------|:-----:|
| create | ✅ |
| read | ✅ |
| update | ✅ |
| delete | ✅ |

#### Order

| Action | admin |
|--------|:-----:|
| create | ✅ |
| read | ✅ |
| update | ✅ |
| delete | ✅ |

#### Payment

| Action | admin |
|--------|:-----:|
| create | ✅ |
| read | ✅ |
| update | ✅ |
| delete | ✅ |

#### Restaurant

| Action | admin |
|--------|:-----:|
| create | ✅ |
| read | ✅ |
| update | ✅ |
| delete | ✅ |

#### Revenue

| Action | admin |
|--------|:-----:|
| create | ✅ |
| read | ✅ |
| update | ✅ |
| delete | ✅ |

### Transition Permissions

#### Customer Transitions

| Transition | Allowed Roles |
|------------|---------------|
| `inactive` | admin |

#### Delivery Transitions

| Transition | Allowed Roles |
|------------|---------------|
| `archived` | admin |

#### Driver Transitions

| Transition | Allowed Roles |
|------------|---------------|
| `archived` | admin |

#### Menu Transitions

| Transition | Allowed Roles |
|------------|---------------|
| `archived` | admin |

#### Notification Transitions

| Transition | Allowed Roles |
|------------|---------------|
| `archived` | admin |

#### Order Transitions

| Transition | Allowed Roles |
|------------|---------------|
| `shipped` | admin |
| `paid` | admin |
| `completed` | admin |

#### Payment Transitions

| Transition | Allowed Roles |
|------------|---------------|
| `archived` | admin |

#### Restaurant Transitions

| Transition | Allowed Roles |
|------------|---------------|
| `archived` | admin |

#### Revenue Transitions

| Transition | Allowed Roles |
|------------|---------------|
| `archived` | admin |

## Multi-Tenancy

Every record belongs to a tenant via the `tenant_id` column.

### How Tenant Isolation Works

```
Tenant A: Can only see/modify data where tenant_id = 'A'
Tenant B: Can only see/modify data where tenant_id = 'B'
```

The server sets the tenant context on every request:

```sql
SET app.tenant_id = 'tenant-uuid-from-header';
SET app.user_id = 'user-uuid-from-header';
SET app.user_role = 'role-from-header';
```

All queries then go through RLS policies that enforce tenant isolation.

### Cross-Tenant Access

Cross-tenant queries are **impossible** by design. Even admin users can only access data within their own tenant. There is no super-admin or cross-tenant role.

## Row-Level Security

RLS policies are enforced at the PostgreSQL level, making data isolation unbypassable.

### Policy Structure

```sql
-- 1. Tenant isolation (applied to ALL operations)
CREATE POLICY tenant_isolation ON customer
  FOR ALL
  USING (tenant_id = current_setting('app.tenant_id')::uuid);

-- 2. Read: owner or admin
CREATE POLICY read_policy ON customer
  FOR SELECT
  USING (
    owner_id = current_setting('app.user_id')::uuid
    OR current_setting('app.user_role') IN ('admin')
  );

-- 3. Insert: must set own owner_id
CREATE POLICY insert_policy ON customer
  FOR INSERT
  WITH CHECK (
    tenant_id = current_setting('app.tenant_id')::uuid
    AND owner_id = current_setting('app.user_id')::uuid
  );

-- 4. Update: owner or admin
CREATE POLICY update_policy ON customer
  FOR UPDATE
  USING (
    owner_id = current_setting('app.user_id')::uuid
    OR current_setting('app.user_role') = 'admin'
  );

-- 5. Delete: admin only
CREATE POLICY delete_policy ON customer
  FOR DELETE
  USING (current_setting('app.user_role') = 'admin');
```

## SDK Authentication

### TypeScript

```typescript
import { BackendFactoryClient } from './sdk-typescript';

// Header-based auth
const client = new BackendFactoryClient({
  baseUrl: 'http://localhost:3000',
  tenantId: 'your-tenant-uuid',
  userId: 'your-user-uuid',
  role: 'admin',
});

// JWT-based auth
const client = new BackendFactoryClient({
  baseUrl: 'http://localhost:3000',
  token: 'eyJhbGciOiJIUzI1NiJ9...',
});
```

### Python

```python
from backend_factory import BackendFactoryClient

# Header-based auth
client = BackendFactoryClient(
    base_url='http://localhost:3000',
    tenant_id='your-tenant-uuid',
    user_id='your-user-uuid',
    role='admin',
)

# JWT-based auth
client = BackendFactoryClient(
    base_url='http://localhost:3000',
    token='eyJhbGciOiJIUzI1NiJ9...',
)
```

### React

```tsx
<BackendFactoryProvider config={{
  baseUrl: 'http://localhost:3000',
  tenantId: 'your-tenant-uuid',
  userId: 'your-user-uuid',
  role: 'admin',
  // OR
  token: 'eyJhbGciOiJIUzI1NiJ9...',
}}>
  <App />
</BackendFactoryProvider>
```

## Security Best Practices

### JWT Secret

- Use a minimum 32-character random string
- Never commit to version control
- Rotate periodically
- Generate with: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`

### HTTPS

- Always use HTTPS in production
- All auth headers are sent in plaintext — HTTPS encrypts them
- Use Let's Encrypt for free SSL certificates

### Rate Limiting

- Default: 100 requests per 15-minute window per IP
- Configure via `RATE_LIMIT_MAX` and `RATE_LIMIT_WINDOW`
- Stricter limits for auth endpoints

### CORS

- Restrict `CORS_ORIGINS` to your frontend domain
- Never use `*` in production

```env
CORS_ORIGINS=https://yourdomain.com,https://admin.yourdomain.com
```

### Input Validation

- All request bodies are validated against Zod schemas
- Field type, length, format, and enum values are enforced
- SQL injection is prevented by parameterized queries
- XSS is mitigated by JSON-only responses

