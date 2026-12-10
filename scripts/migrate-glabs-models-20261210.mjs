#!/usr/bin/env node

import { getPgPool, closePgPool } from '../lib/db-pg.js';
import { migrateGlabsModels } from '../lib/schema/migrate-glabs-models.mjs';

const args = process.argv.slice(2);
const isApply = args.includes('--apply');
const dryRun = !isApply || args.includes('--dry-run');

async function main() {
  const pool = getPgPool();
  const client = await pool.connect();
  try {
    const schemaRes = await client.query('SELECT current_schema() AS schema_name');
    const schemaName = schemaRes.rows[0]?.schema_name || process.env.PG_SEARCH_PATH || 'public';
    const summary = await migrateGlabsModels(client, { dryRun });
    console.log(JSON.stringify({ mode: dryRun ? 'dry-run' : 'apply', schema: schemaName, summary }, null, 2));
  } finally {
    client.release();
    await closePgPool();
  }
}

main().catch((err) => {
  console.error('[migrate-glabs-models] Failed:', err.message);
  process.exit(1);
});
