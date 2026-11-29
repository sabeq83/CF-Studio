import { Pool } from 'pg';
import { loadAndValidateDbEnv } from '../db-env-validator.js';

const ALLOWED_SCHEMAS = new Set(['dev', 'staging']);
const ADVISORY_LOCK_KEY = 'makna_research_v2_bridge';

export const RESEARCH_V2_MIGRATION_SQL = `
CREATE TABLE IF NOT EXISTS research_batches (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  brand_id TEXT,
  name TEXT,
  input_mode TEXT NOT NULL,
  execution_mode TEXT NOT NULL DEFAULT 'manual_review',
  marketplace TEXT NOT NULL DEFAULT 'auto',
  tag_1 TEXT,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'created',
  counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  batch_token_hash TEXT NOT NULL,
  token_expires_at TIMESTAMPTZ NOT NULL,
  created_by TEXT,
  error TEXT,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_rb_input_mode CHECK (input_mode IN ('keywords', 'urls')),
  CONSTRAINT chk_rb_execution_mode CHECK (execution_mode IN ('full_auto', 'manual_review')),
  CONSTRAINT chk_rb_status CHECK (
    status IN ('created', 'scraping', 'awaiting_pre_studio', 'processing_studio', 'ready_for_review', 'published', 'failed')
  )
);

CREATE INDEX IF NOT EXISTS idx_rb_tenant_created
  ON research_batches (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rb_tenant_status
  ON research_batches (tenant_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS research_items (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES research_batches(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL,
  item_key TEXT NOT NULL,
  query_id INTEGER,
  rank INTEGER,
  position INTEGER,
  keyword_label TEXT,
  input_url TEXT,
  source_url TEXT,
  canonical_url TEXT,
  normalized_source_url TEXT,
  url_produk_lengkap TEXT,
  marketplace TEXT,
  input_context JSONB NOT NULL DEFAULT '{}'::jsonb,
  raw_product JSONB NOT NULL DEFAULT '{}'::jsonb,
  raw_photo_url TEXT,
  uploaded_photo_url TEXT,
  gallery_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  gallery_scores JSONB NOT NULL DEFAULT '[]'::jsonb,
  selected_photo_index INTEGER NOT NULL DEFAULT 0,
  selected_photo_source TEXT NOT NULL DEFAULT 'scrape',
  studio_mode TEXT NOT NULL DEFAULT 'clean',
  studio_prompt_note TEXT,
  studio_status TEXT NOT NULL DEFAULT 'pending',
  studio_provider TEXT,
  studio_task_id TEXT,
  studio_error TEXT,
  clean_photo_url TEXT,
  copy_draft JSONB,
  copy_warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  copy_errors JSONB NOT NULL DEFAULT '[]'::jsonb,
  duplicate_product_id TEXT,
  affiliate_link TEXT,
  affiliate_tag TEXT,
  affiliate_error TEXT,
  included BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'complete',
  error TEXT,
  published_product_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_ri_batch_item_key UNIQUE (batch_id, item_key),
  CONSTRAINT chk_ri_photo_source CHECK (selected_photo_source IN ('scrape', 'gallery', 'upload')),
  CONSTRAINT chk_ri_studio_mode CHECK (studio_mode IN ('clean', 'use_original', 'skip')),
  CONSTRAINT chk_ri_studio_status CHECK (studio_status IN ('pending', 'queued', 'processing', 'completed', 'skipped', 'failed'))
);

CREATE INDEX IF NOT EXISTS idx_ri_batch_order
  ON research_items (batch_id, query_id ASC NULLS LAST, rank ASC NULLS LAST, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_ri_tenant_studio_processing
  ON research_items (tenant_id, studio_status, studio_provider)
  WHERE studio_status = 'processing';
`;

export function parseMigrateArgs(argv = process.argv.slice(2)) {
  let schema = 'dev';
  let apply = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') {
      apply = true;
    } else if (arg === '--dry-run') {
      apply = false;
    } else if (arg.startsWith('--schema=')) {
      schema = arg.slice('--schema='.length).trim();
    } else if (arg === '--schema') {
      schema = String(argv[i + 1] || '').trim();
      i += 1;
    }
  }

  if (!ALLOWED_SCHEMAS.has(schema)) {
    throw new Error(`Schema "${schema}" tidak diizinkan. Hanya "dev" atau "staging" yang diterima.`);
  }

  return { schema, apply };
}

export async function migrateResearchV2({ schema = 'dev', apply = false } = {}) {
  if (!ALLOWED_SCHEMAS.has(schema)) {
    throw new Error(`Schema "${schema}" tidak diizinkan. Hanya "dev" atau "staging".`);
  }

  const env = loadAndValidateDbEnv({ requireDevSchema: false });
  const pool = new Pool({
    host: env.host,
    port: env.port,
    user: env.user,
    password: env.password,
    database: env.database,
    max: 1
  });

  const client = await pool.connect();
  try {
    await client.query(`SET search_path TO "${schema}", public`);
    await client.query(`SELECT pg_advisory_lock(hashtext($1))`, [ADVISORY_LOCK_KEY]);
    if (!apply) {
      return { ok: true, applied: false, schema };
    }
    await client.query('BEGIN');
    await client.query(RESEARCH_V2_MIGRATION_SQL);
    await client.query('COMMIT');
    return { ok: true, applied: true, schema };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await client.query(`SELECT pg_advisory_unlock(hashtext($1))`, [ADVISORY_LOCK_KEY]).catch(() => {});
    client.release();
    await pool.end();
  }
}

const isCli = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isCli) {
  const args = parseMigrateArgs();
  migrateResearchV2(args)
    .then((res) => {
      console.log(JSON.stringify(res));
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
