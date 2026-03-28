# Generated Backend — Deployment Guide

> Deploy your backend to production.

## Table of Contents

- [Pre-Deployment Checklist](#pre-deployment-checklist)
- [Deploy to Railway](#deploy-to-railway)
- [Deploy to Render](#deploy-to-render)
- [Deploy to Fly.io](#deploy-to-flyio)
- [Deploy with Docker](#deploy-with-docker)
- [Deploy to VPS](#deploy-to-vps)
- [Database Production Setup](#database-production-setup)
- [Environment Configuration](#environment-configuration)
- [Monitoring](#monitoring)

---

## Pre-Deployment Checklist

Before deploying, verify:

- [ ] All tests passing: `npm test`
- [ ] Environment variables configured for production
- [ ] `JWT_SECRET` is a strong, unique value
- [ ] `NODE_ENV=production`
- [ ] Database migrations applied
- [ ] RLS policies enabled
- [ ] Rate limiting configured
- [ ] CORS configured for your frontend domain
- [ ] HTTPS enabled

## Deploy to Railway

**Easiest option — recommended for getting started.**

### 1. Create project

```bash
npm install -g @railway/cli
railway login
railway init
```

### 2. Add PostgreSQL

```bash
railway add -p postgresql
```

### 3. Configure environment

```bash
railway variables set NODE_ENV=production
railway variables set JWT_SECRET=$(openssl rand -hex 32)
railway variables set PORT=3000
```

### 4. Deploy

```bash
railway up
```

Railway auto-detects Node.js and sets `DATABASE_URL` from the PostgreSQL service.

## Deploy to Render

### 1. Create `render.yaml`

```yaml
services:
  - type: web
    name: generated-backend
    runtime: node
    buildCommand: npm install && npm run build
    startCommand: npm start
    envVars:
      - key: NODE_ENV
        value: production
      - key: JWT_SECRET
        generateValue: true
      - key: DATABASE_URL
        fromDatabase:
          name: generated-backend-db
          property: connectionString

databases:
  - name: generated-backend-db
    plan: free
```

### 2. Connect GitHub and deploy

Push to GitHub → Connect repo in Render dashboard → Auto-deploy.

## Deploy to Fly.io

### 1. Install and configure

```bash
curl -L https://fly.io/install.sh | sh
fly auth login
fly launch --name generated-backend
```

### 2. Create PostgreSQL

```bash
fly postgres create --name generated-backend-db
fly postgres attach generated-backend-db
```

### 3. Set secrets

```bash
fly secrets set JWT_SECRET=$(openssl rand -hex 32)
fly secrets set NODE_ENV=production
```

### 4. Deploy

```bash
fly deploy
```

## Deploy with Docker

### Dockerfile

```dockerfile
FROM node:18-alpine

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm ci --only=production

# Copy source
COPY . .

# Build (if needed)
RUN npm run build || true

EXPOSE 3000

CMD ["node", "src/index.js"]
```

### docker-compose.yml

```yaml
version: '3.8'
services:
  api:
    build: .
    ports:
      - '3000:3000'
    environment:
      - NODE_ENV=production
      - DATABASE_URL=postgresql://postgres:postgres@db:5432/generated_backend
      - JWT_SECRET=${JWT_SECRET}
    depends_on:
      - db

  db:
    image: postgres:14-alpine
    environment:
      - POSTGRES_DB=generated_backend
      - POSTGRES_USER=postgres
      - POSTGRES_PASSWORD=postgres
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
```

### Build and run

```bash
docker-compose up -d
```

## Deploy to VPS

For DigitalOcean, Linode, Hetzner, or any Linux server:

### 1. Server setup

```bash
# Install Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Install PostgreSQL
sudo apt install -y postgresql-14

# Install PM2 for process management
sudo npm install -g pm2
```

### 2. Clone and install

```bash
git clone <your-repo> /var/www/generated-backend
cd /var/www/generated-backend
npm ci --only=production
```

### 3. Configure environment

```bash
cp .env.example .env
nano .env  # Edit with production values
```

### 4. Run with PM2

```bash
pm2 start src/index.js --name generated-backend
pm2 save
pm2 startup  # Auto-start on reboot
```

### 5. Nginx reverse proxy

```nginx
server {
    listen 80;
    server_name api.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 6. SSL with Let's Encrypt

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d api.yourdomain.com
```

## Database Production Setup

### Supabase (Managed)

1. Use Pro plan ($25/month) for production workloads
2. Enable Point-in-Time Recovery
3. Set connection pooling mode to `transaction`
4. Enable RLS on all tables (already configured)

### Self-Hosted PostgreSQL

```sql
-- Create production database
CREATE DATABASE generated_backend_prod;

-- Create app user (least privilege)
CREATE USER app_user WITH PASSWORD 'strong-password-here';
GRANT CONNECT ON DATABASE generated_backend_prod TO app_user;
GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
```

### Backups

```bash
# Daily backup cron
0 3 * * * pg_dump generated_backend_prod | gzip > /backups/$(date +\%Y\%m\%d).sql.gz
```

## Environment Configuration

### Production `.env`

```env
NODE_ENV=production
PORT=3000

# Database
DATABASE_URL=postgresql://app_user:password@db-host:5432/generated_backend_prod

# Auth
JWT_SECRET=<64-char-hex-string>
JWT_EXPIRES_IN=1h

# Security
RATE_LIMIT_MAX=60
RATE_LIMIT_WINDOW=1m
CORS_ORIGINS=https://yourdomain.com

# Logging
LOG_LEVEL=warn
```

## Monitoring

### Health Check Endpoint

```bash
curl https://api.yourdomain.com/health
# {"status":"ok","timestamp":"...","uptime":12345}
```

### PM2 Monitoring

```bash
pm2 monit           # Real-time dashboard
pm2 logs generated-backend  # View logs
pm2 status          # Process status
```

### Uptime Monitoring

Set up a health check ping with any monitoring service (UptimeRobot, Better Uptime, etc.) pointed at your `/health` endpoint.

