# Generated Backend — Installation Guide

> Complete setup instructions for development and production.

## Table of Contents

- [System Requirements](#system-requirements)
- [Project Setup](#project-setup)
- [Database Setup](#database-setup)
- [Environment Variables](#environment-variables)
- [SDK Installation](#sdk-installation)
- [Verification](#verification)
- [Troubleshooting](#troubleshooting)

---

## System Requirements

| Requirement | Version | Notes |
|-------------|---------|-------|
| Node.js | >= 18.0 | LTS recommended |
| npm | >= 9.0 | Comes with Node.js |
| PostgreSQL | >= 14 | Or use Supabase |
| Git | >= 2.0 | For version control |

### Optional

| Tool | Purpose |
|------|--------|
| Docker | Containerized deployment |
| Redis | Caching + rate limiting (future) |
| Supabase CLI | Local Supabase development |

## Project Setup

### 1. Clone the Repository

```bash
git clone <your-repo-url>
cd generated-backend
```

### 2. Install Dependencies

```bash
# Backend
npm install

# TypeScript SDK
cd sdk-typescript && npm install && cd ..

# React SDK
cd sdk-react && npm install && cd ..

# Python SDK
cd sdk-python && pip install -e .
```

### 3. Project Structure

```
generated-backend/
├── src/                    # Backend source
│   ├── routes/             # API endpoints
│   ├── middleware/         # Auth, validation, permissions
│   ├── models/            # Database models
│   └── services/          # Business logic
├── migrations/            # Database migrations
├── sdk-typescript/        # TypeScript SDK
├── sdk-python/            # Python SDK
├── sdk-react/             # React Hooks SDK
├── docs/                  # Generated documentation
├── tests/                 # Test suites
├── .env                   # Environment variables
└── package.json
```

## Database Setup

### Option A: Supabase (Recommended)

1. Create a project at [supabase.com](https://supabase.com)
2. Copy your project URL and keys from Settings → API
3. Add to `.env`:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_KEY=eyJ...
```

4. Run migrations:

```bash
npm run migrate
```

### Option B: Local PostgreSQL

1. Install PostgreSQL:

```bash
# macOS
brew install postgresql@14

# Ubuntu
sudo apt install postgresql-14

# Windows
# Download from postgresql.org
```

2. Create database:

```bash
createdb generated_backend
```

3. Add to `.env`:

```env
DATABASE_URL=postgresql://user:password@localhost:5432/generated_backend
```

4. Run migrations:

```bash
npm run migrate
```

### Option C: Docker

```bash
docker run -d \
  --name generated-backend-db \
  -e POSTGRES_DB=generated_backend \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -p 5432:5432 \
  postgres:14-alpine
```

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|------------|
| `DATABASE_URL` | Yes* | — | PostgreSQL connection string |
| `SUPABASE_URL` | Yes* | — | Supabase project URL |
| `SUPABASE_ANON_KEY` | Yes* | — | Supabase anonymous key |
| `SUPABASE_SERVICE_KEY` | Yes* | — | Supabase service role key |
| `PORT` | No | `3000` | Server port |
| `NODE_ENV` | No | `development` | Environment mode |
| `JWT_SECRET` | Yes | — | JWT signing key (min 32 chars) |
| `JWT_EXPIRES_IN` | No | `24h` | Token expiration time |
| `RATE_LIMIT_MAX` | No | `100` | Max requests per window |
| `RATE_LIMIT_WINDOW` | No | `15m` | Rate limit window |
| `LOG_LEVEL` | No | `info` | Logging level |

*Either `DATABASE_URL` or `SUPABASE_URL` + keys are required.

## SDK Installation

### TypeScript SDK

```bash
cd sdk-typescript
npm install
npm run build
```

Or install as a package:

```bash
npm install ./sdk-typescript
```

### Python SDK

```bash
cd sdk-python
pip install -e .
```

Or install from built package:

```bash
pip install ./sdk-python
```

Dependencies: `pydantic>=2.0`, `requests>=2.28`, `httpx>=0.24`

### React SDK

```bash
cd sdk-react
npm install
```

Peer dependencies:

```bash
npm install react react-dom @tanstack/react-query react-hook-form @hookform/resolvers zod
```

## Verification

Run these commands to verify your installation:

### 1. Check database connection

```bash
npm run migrate:status
```

### 2. Start the server

```bash
npm run dev
```

### 3. Health check

```bash
curl http://localhost:3000/health
# Expected: {"status":"ok","timestamp":"..."}
```

### 4. Run tests

```bash
npm test
```

## Troubleshooting

### Database connection refused

```
Error: connect ECONNREFUSED 127.0.0.1:5432
```

**Fix:** Ensure PostgreSQL is running:

```bash
# macOS
brew services start postgresql@14

# Linux
sudo systemctl start postgresql
```

### Permission denied on RLS

```
Error: new row violates row-level security policy
```

**Fix:** Ensure you're passing the correct `X-Tenant-Id` header matching the data.

### JWT_SECRET not set

```
Error: JWT_SECRET environment variable is required
```

**Fix:** Add `JWT_SECRET` to your `.env` file. Use a random 32+ character string:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Port already in use

```
Error: EADDRINUSE :::3000
```

**Fix:** Change port in `.env` or kill the process:

```bash
PORT=3001 npm run dev
# Or
npx kill-port 3000
```

### Module not found

```
Error: Cannot find module '...'
```

**Fix:** Re-install dependencies:

```bash
rm -rf node_modules package-lock.json
npm install
```

