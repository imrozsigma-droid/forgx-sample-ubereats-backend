/**
 * ⚡ Transaction Helper
 * Automatic BEGIN/COMMIT/ROLLBACK with retry on serialization failure.
 */

import { pool } from './poolConfig.js';

/**
 * Run callback inside a transaction
 * @param {function} callback - async (client) => result
 * @param {object} opts - { retries, isolationLevel }
 * @returns {*} callback result
 */
export async function withTransaction(callback, opts = {}) {
  const { retries = 3, isolationLevel = 'READ COMMITTED' } = opts;

  for (let attempt = 1; attempt <= retries; attempt++) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL ' + isolationLevel);
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');

      // Retry on serialization failure
      if (err.code === '40001' && attempt < retries) {
        const delay = Math.pow(2, attempt) * 100;
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }

      throw err;
    } finally {
      client.release();
    }
  }
}

/**
 * Run multiple operations atomically
 * @param {Array<function>} operations - async (client) => result
 * @returns {Array} results
 */
export async function withBatchTransaction(operations) {
  return withTransaction(async (client) => {
    const results = [];
    for (const op of operations) {
      results.push(await op(client));
    }
    return results;
  });
}
