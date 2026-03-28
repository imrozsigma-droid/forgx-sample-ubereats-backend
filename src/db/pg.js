/**
 * 🗄️ PostgreSQL Direct Client
 * Used for migrations and raw SQL queries.
 */

import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    'Missing DATABASE_URL in .env\n' +
    'Get it from: Supabase Dashboard → Project Settings → Database → Connection string'
  );
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false,
  options: '-c timezone=UTC',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

export async function query(text, params) {
  const start = Date.now();
  const result = await pool.query(text, params);
  const duration = Date.now() - start;
  if (duration > 1000) {
    console.warn('⚠️ Slow query (' + duration + 'ms):', text.substring(0, 100));
  }
  return result;
}

export default pool;
