# Generated Backend — Quick Start Guide

> Get your backend running in under 5 minutes.

## Prerequisites

- Node.js >= 18.0
- PostgreSQL >= 14 (or Supabase account)
- npm or yarn

## Step 1: Install Dependencies

```bash
cd generated-backend
npm install
```

## Step 2: Configure Environment

Create a `.env` file:

```env
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/generated_backend
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_KEY=your-service-key

# Server
PORT=3000
NODE_ENV=development

# Auth
JWT_SECRET=your-secret-key-min-32-chars
JWT_EXPIRES_IN=24h
```

## Step 3: Set Up Database

Run migrations to create tables:

```bash
npm run migrate
```

This creates the following tables:

- `customer` — 7 columns, 2 states
- `delivery` — 7 columns, 2 states
- `driver` — 7 columns, 2 states
- `menu` — 7 columns, 2 states
- `notification` — 7 columns, 2 states
- `order` — 7 columns, 4 states
- `payment` — 7 columns, 2 states
- `restaurant` — 7 columns, 2 states
- `revenue` — 7 columns, 2 states

Verify with:

```bash
npm run migrate:status
```

## Step 4: Start the Server

```bash
# Development (with hot reload)
npm run dev

# Production
npm start
```

Server starts at `http://localhost:3000`.

## Step 5: Make Your First Request

### Create a Customer

```bash
curl -X POST http://localhost:3000/api/customer \
  -H 'Content-Type: application/json' \
  -H 'X-Tenant-Id: tenant-001' \
  -H 'X-User-Id: user-001' \
  -H 'X-User-Role: admin' \
  -d '{
    "name": "My first name"
  }'
```

### List Customers

```bash
curl http://localhost:3000/api/customer \
  -H 'X-Tenant-Id: tenant-001' \
  -H 'X-User-Id: user-001' \
  -H 'X-User-Role: admin'
```

### Inactive a Customer

```bash
curl -X PUT http://localhost:3000/api/customer/{id}/inactive \
  -H 'X-Tenant-Id: tenant-001' \
  -H 'X-User-Id: user-001' \
  -H 'X-User-Role: admin'
```

## Step 6: Use the SDK

### TypeScript

```typescript
import { BackendFactoryClient } from './sdk-typescript';

const client = new BackendFactoryClient({
  baseUrl: 'http://localhost:3000',
  tenantId: 'tenant-001',
  userId: 'user-001',
  role: 'admin',
});

const items = await client.customer.list();
console.log(items.data);
```

### Python

```python
from backend_factory import BackendFactoryClient

client = BackendFactoryClient(
    base_url='http://localhost:3000',
    tenant_id='tenant-001',
    user_id='user-001',
    role='admin',
)

items = client.customer.list()
print(items.data)
```

### React

```tsx
import { BackendFactoryProvider, useCustomerList } from './sdk-react';

function App() {
  return (
    <BackendFactoryProvider config={{
      baseUrl: 'http://localhost:3000',
      tenantId: 'tenant-001',
      userId: 'user-001',
      role: 'admin',
    }}>
      <CustomerList />
    </BackendFactoryProvider>
  );
}

function CustomerList() {
  const { data, isLoading } = useCustomerList();
  if (isLoading) return <div>Loading...</div>;
  return <pre>{JSON.stringify(data, null, 2)}</pre>;
}
```

## Next Steps

- Read the [API Reference](./api-reference.md) for all endpoints
- Read the [Authentication Guide](./authentication.md) for auth setup
- Read the [Deployment Guide](./deployment.md) to go to production
- Read the [Schema Documentation](./schema.md) for database details
- Read the [State Machine Reference](./state-machines.md) for workflow logic

