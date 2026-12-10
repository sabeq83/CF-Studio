import pkg from 'pg';
import { AsyncLocalStorage } from 'async_hooks';
import { assertSafeTestDbEnv } from './db-env-validator.js';
import { parseTimestampUtc } from './date-wib.js';
const { Pool, types } = pkg;

// Parse tipe PostgreSQL DATE (OID: 1082) sebagai raw string 'YYYY-MM-DD'
// Mencegah pergeseran hari akibat konversi UTC vs Local Timezone
types.setTypeParser(1082, (val) => val);

// PostgreSQL server memakai TimeZone = Etc/UTC, sehingga kolom TIMESTAMP WITHOUT TIME ZONE (OID: 1114)
// menyimpan jam UTC tanpa offset. Paksa parsing sebagai UTC agar node-postgres tidak menganggapnya
// sebagai waktu lokal proses Node.js (TZ=Asia/Jakarta) dan menggesernya mundur -7 jam.
types.setTypeParser(1114, (val) => parseTimestampUtc(val));

const pgTransactionContext = new AsyncLocalStorage();

const PG_HOST = process.env.PGHOST || '100.78.186.123';
const PG_PORT = parseInt(process.env.PGPORT || '5432', 10);
const PG_USER = process.env.PGUSER || 'makna_user';
const PG_PASSWORD = process.env.PGPASSWORD || 'maknagridpass';
const PG_DATABASE = process.env.PGDATABASE || 'maknaflow_db';

let pool;
let pendingSchemaMigrationsPromise = null;

export function getPgPool() {
  if (!pool) {
    if (process.env.NODE_TEST_CONTEXT) {
      assertSafeTestDbEnv();
    }
    const rawSearchPath = process.env.PG_SEARCH_PATH || 'public';
    const schemas = rawSearchPath.split(',').map(s => s.trim()).filter(Boolean);
    if (!schemas.includes('public')) schemas.push('public');
    const searchPath = schemas.join(',');
    pool = new Pool({
      host: PG_HOST,
      port: PG_PORT,
      user: PG_USER,
      password: PG_PASSWORD,
      database: PG_DATABASE,
      max: parseInt(process.env.PGPOOL_MAX || '20', 10),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: parseInt(process.env.PG_CONNECT_TIMEOUT_MS || '15000', 10),
      options: `-c search_path=${searchPath}`,
    });

    pool.on('error', (err) => {
      console.error('[PostgreSQL Pool Error]', err);
    });

    pool.on('connect', (client) => {
      client.query(`SET search_path TO ${searchPath};`).catch(err => {
        console.error(`[PostgreSQL] Failed to set search_path to ${searchPath}:`, err.message);
      });
    });

    console.log(`[PostgreSQL] Connection Pool initialized to ${PG_HOST}:${PG_PORT}/${PG_DATABASE} (schema: ${searchPath})`);

    if (process.env.DISABLE_AUTO_MIGRATIONS !== 'true') {
    const migrateContentFlowTenant = async () => {
      let migrationClient;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_contentflow_tenant_v1'));`);
        await migrationClient.query(`
          ALTER TABLE content_flow_items
            ADD COLUMN IF NOT EXISTS catatan TEXT,
            ADD COLUMN IF NOT EXISTS tenant_id TEXT,
            ADD COLUMN IF NOT EXISTS migration_source TEXT,
            ADD COLUMN IF NOT EXISTS migration_batch_id TEXT,
            ADD COLUMN IF NOT EXISTS legacy_id TEXT,
            ADD COLUMN IF NOT EXISTS legacy_url_asset TEXT,
            ADD COLUMN IF NOT EXISTS asset_migration_status TEXT;
          UPDATE content_flow_items SET tenant_id='default_tenant' WHERE tenant_id IS NULL;
          ALTER TABLE content_flow_items ALTER COLUMN tenant_id SET DEFAULT 'default_tenant';
          ALTER TABLE content_flow_items ALTER COLUMN tenant_id SET NOT NULL;
        `);
        const duplicates = await migrationClient.query(`
          SELECT video_id, tenant_id, COUNT(*)::int AS count
          FROM content_flow_items
          GROUP BY video_id, tenant_id HAVING COUNT(*) > 1 LIMIT 1
        `);
        if (duplicates.rowCount) throw new Error(`Duplicate ContentFlow video_id ditemukan: ${duplicates.rows[0].video_id}`);
        await migrationClient.query(`CREATE INDEX IF NOT EXISTS content_flow_items_tenant_created_idx ON content_flow_items(tenant_id,created_at DESC);`);
        await migrationClient.query(`CREATE INDEX IF NOT EXISTS content_flow_items_tenant_source_idx ON content_flow_items(tenant_id,source_type,source_campaign_id,source_item_id);`);
        await migrationClient.query(`CREATE UNIQUE INDEX IF NOT EXISTS content_flow_items_tenant_video_uq ON content_flow_items(tenant_id,video_id);`);
        console.log('[PostgreSQL] ContentFlow tenant migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi ContentFlow tenant:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_contentflow_tenant_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };
    migrateContentFlowTenant();

    const migrateContentPlannerDualMode = async () => {
      try {
        await pool.query(`
          ALTER TABLE content_planners
            ADD COLUMN IF NOT EXISTS tenant_id TEXT DEFAULT 'default_tenant',
            ADD COLUMN IF NOT EXISTS planner_focus TEXT DEFAULT 'product_campaign',
            ADD COLUMN IF NOT EXISTS brand_context TEXT,
            ADD COLUMN IF NOT EXISTS content_goal TEXT,
            ADD COLUMN IF NOT EXISTS pillars_json TEXT DEFAULT '[]',
            ADD COLUMN IF NOT EXISTS pillar_distribution_mode TEXT DEFAULT 'balanced',
            ADD COLUMN IF NOT EXISTS promotion_context TEXT,
            ADD COLUMN IF NOT EXISTS custom_instructions TEXT,
            ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE,
            ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP WITH TIME ZONE,
            ADD COLUMN IF NOT EXISTS metadata_json JSONB DEFAULT '{}'::jsonb;
          UPDATE content_planners SET tenant_id = 'default_tenant' WHERE tenant_id IS NULL;
          ALTER TABLE content_planners ALTER COLUMN tenant_id SET DEFAULT 'default_tenant';
        `);
        await pool.query(`
          ALTER TABLE content_planner_rows
            ADD COLUMN IF NOT EXISTS tenant_id TEXT DEFAULT 'default_tenant',
            ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'draft',
            ADD COLUMN IF NOT EXISTS metadata_json JSONB DEFAULT '{}'::jsonb,
            ADD COLUMN IF NOT EXISTS title TEXT,
            ADD COLUMN IF NOT EXISTS angle TEXT,
            ADD COLUMN IF NOT EXISTS body TEXT,
            ADD COLUMN IF NOT EXISTS cta TEXT,
            ADD COLUMN IF NOT EXISTS content_subject TEXT,
            ADD COLUMN IF NOT EXISTS product_reference TEXT,
            ADD COLUMN IF NOT EXISTS commercial_intent TEXT DEFAULT 'soft_sell',
            ADD COLUMN IF NOT EXISTS cta_type TEXT DEFAULT 'product';
        `);
        await pool.query(`UPDATE content_planners SET planner_focus = 'product_campaign' WHERE planner_focus IS NULL`);
        console.log('[PostgreSQL] Content Planner dual-mode & archive migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Content Planner dual-mode:', err.message);
      }
    };
    migrateContentPlannerDualMode();

    // Content World / Cartoon Universe support (Tahap 1)
    const migrateContentWorldSupport = async () => {
      try {
        await pool.query(`
          ALTER TABLE content_planners
            ADD COLUMN IF NOT EXISTS content_world TEXT DEFAULT 'real_world',
            ADD COLUMN IF NOT EXISTS knowledge_domain TEXT DEFAULT 'general',
            ADD COLUMN IF NOT EXISTS universe_profile TEXT,
            ADD COLUMN IF NOT EXISTS universe_config_json TEXT,
            ADD COLUMN IF NOT EXISTS use_brand_pillars BOOLEAN DEFAULT true
        `);
        await pool.query(`
          ALTER TABLE content_planner_rows
            ADD COLUMN IF NOT EXISTS main_character TEXT,
            ADD COLUMN IF NOT EXISTS supporting_characters TEXT,
            ADD COLUMN IF NOT EXISTS story_premise TEXT,
            ADD COLUMN IF NOT EXISTS pet_problem TEXT,
            ADD COLUMN IF NOT EXISTS product_role TEXT,
            ADD COLUMN IF NOT EXISTS product_reveal_beat TEXT,
            ADD COLUMN IF NOT EXISTS universe_profile TEXT
        `);
        console.log('[PostgreSQL] Content World / Cartoon Universe migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Content World migration:', err.message);
      }
    };
    migrateContentWorldSupport();

    // Recipe Campaign support (Recipe Planner, Lineage & Full Recipe ContentFlow)
    const migrateRecipeCampaignSupport = async () => {
      try {
        await pool.query(`
          ALTER TABLE content_planners
            ADD COLUMN IF NOT EXISTS recipe_config_json JSONB DEFAULT '{}'::jsonb,
            ADD COLUMN IF NOT EXISTS products_snapshot_json JSONB DEFAULT '[]'::jsonb,
            ADD COLUMN IF NOT EXISTS target_language TEXT DEFAULT 'id-ID';
        `);
        await pool.query(`
          ALTER TABLE content_planner_rows
            ADD COLUMN IF NOT EXISTS recipe_idea_json JSONB,
            ADD COLUMN IF NOT EXISTS recipe_revision INTEGER DEFAULT 1,
            ALTER COLUMN pillar DROP NOT NULL,
            ALTER COLUMN category_cep DROP NOT NULL,
            ALTER COLUMN ws_matrix DROP NOT NULL,
            ALTER COLUMN context DROP NOT NULL,
            ALTER COLUMN vfo DROP NOT NULL,
            ALTER COLUMN strategic_angle DROP NOT NULL,
            ALTER COLUMN product DROP NOT NULL;
        `);
        await pool.query(`
          ALTER TABLE content_flow_items
            ADD COLUMN IF NOT EXISTS recipe_text_markdown TEXT,
            ADD COLUMN IF NOT EXISTS recipe_text_plain TEXT,
            ADD COLUMN IF NOT EXISTS recipe_payload_json JSONB,
            ADD COLUMN IF NOT EXISTS social_media_package_json JSONB,
            ADD COLUMN IF NOT EXISTS content_kind TEXT DEFAULT 'generic',
            ADD COLUMN IF NOT EXISTS recipe_revision INTEGER DEFAULT 1;
        `);
        await pool.query(`
          ALTER TABLE pillar_campaign_items
            ADD COLUMN IF NOT EXISTS content_kind TEXT DEFAULT 'generic',
            ADD COLUMN IF NOT EXISTS recipe_revision INTEGER DEFAULT 1;
        `);
        console.log('[PostgreSQL] Recipe Campaign migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Recipe Campaign migration:', err.message);
      }
    };
    migrateRecipeCampaignSupport();

    // AI Token Usage & Cost Meter Ledger
    const migrateAiTokenUsageLedger = async () => {
      try {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS ai_token_usage_ledger (
            id BIGSERIAL PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            feature_name TEXT NOT NULL,
            model_name TEXT NOT NULL,
            prompt_tokens INTEGER NOT NULL DEFAULT 0,
            candidates_tokens INTEGER NOT NULL DEFAULT 0,
            cached_tokens INTEGER NOT NULL DEFAULT 0,
            total_tokens INTEGER NOT NULL DEFAULT 0,
            estimated_cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
            estimated_cost_idr NUMERIC(12, 2) NOT NULL DEFAULT 0,
            meta_json JSONB DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_ai_token_ledger_tenant_date ON ai_token_usage_ledger (tenant_id, created_at DESC);
          CREATE INDEX IF NOT EXISTS idx_ai_token_ledger_feature ON ai_token_usage_ledger (feature_name);
          CREATE INDEX IF NOT EXISTS idx_ai_token_ledger_model ON ai_token_usage_ledger (model_name);
        `);
        console.log('[PostgreSQL] AI Token Usage Ledger migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] AI Token Usage Ledger migration:', err.message);
      }
    };
    migrateAiTokenUsageLedger();

    // Hermes Research to Content Planner Lineage & Row Evidence Migration (Tahap 1)
    const migrateContentPlannerResearchAndEvidence = async () => {
      try {
        await pool.query(`
          ALTER TABLE content_planners
            ADD COLUMN IF NOT EXISTS research_revision_id TEXT,
            ADD COLUMN IF NOT EXISTS research_snapshot_sha256 TEXT,
            ADD COLUMN IF NOT EXISTS research_query TEXT,
            ADD COLUMN IF NOT EXISTS research_status TEXT NOT NULL DEFAULT 'none',
            ADD COLUMN IF NOT EXISTS researched_at TIMESTAMP WITH TIME ZONE,
            ADD COLUMN IF NOT EXISTS research_source_policy TEXT,
            ADD COLUMN IF NOT EXISTS research_schema_version TEXT;
        `);

        await pool.query(`
          CREATE TABLE IF NOT EXISTS content_planner_row_evidence (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            planner_id TEXT NOT NULL,
            planner_row_id TEXT NOT NULL,
            research_revision_id TEXT NOT NULL,
            angle_id TEXT,
            insight_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
            source_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
            product_fact_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
            risk_level TEXT NOT NULL DEFAULT 'low',
            evidence_status TEXT NOT NULL DEFAULT 'allocated',
            evidence_snapshot_json JSONB NOT NULL,
            evidence_sha256 TEXT NOT NULL,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT uq_cpr_evidence UNIQUE (tenant_id, planner_id, planner_row_id)
          );
        `);

        await pool.query(`CREATE INDEX IF NOT EXISTS idx_cpr_evidence_planner ON content_planner_row_evidence (tenant_id, planner_id);`);
        await pool.query(`CREATE INDEX IF NOT EXISTS idx_cpr_evidence_revision ON content_planner_row_evidence (tenant_id, research_revision_id);`);
        console.log('[PostgreSQL] Content Planner Research & Evidence migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Content Planner Research & Evidence migration failed:', err.message);
      }
    };
    migrateContentPlannerResearchAndEvidence();

    // Cartoon Universe support on Pillar Campaigns (Tahap 2)
    const migrateOpcContentWorld = async () => {
      try {
        await pool.query(`
          ALTER TABLE pillar_campaigns
            ADD COLUMN IF NOT EXISTS content_world TEXT DEFAULT 'real_world',
            ADD COLUMN IF NOT EXISTS story_template TEXT,
            ADD COLUMN IF NOT EXISTS universe_profile TEXT,
            ADD COLUMN IF NOT EXISTS universe_snapshot_json TEXT
        `);
        console.log('[PostgreSQL] OPC Content World migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] OPC Content World:', err.message);
      }
    };
    migrateOpcContentWorld();

    // Motion Text & Transitions support on Pillar Campaigns
    const migrateMotionTextAndTransitions = async () => {
      try {
        await pool.query(`
          ALTER TABLE pillar_campaigns
            ADD COLUMN IF NOT EXISTS enable_motion_text INTEGER DEFAULT 1,
            ADD COLUMN IF NOT EXISTS motion_text_style TEXT DEFAULT 'floating_white_yellow',
            ADD COLUMN IF NOT EXISTS motion_text_position TEXT DEFAULT 'bottom',
            ADD COLUMN IF NOT EXISTS motion_hook_effect TEXT DEFAULT 'pop_bounce',
            ADD COLUMN IF NOT EXISTS motion_story_effect TEXT DEFAULT 'typewriter',
            ADD COLUMN IF NOT EXISTS motion_cta_effect TEXT DEFAULT 'pop_bounce',
            ADD COLUMN IF NOT EXISTS video_transition TEXT DEFAULT 'fade',
            ADD COLUMN IF NOT EXISTS transition_duration DOUBLE PRECISION DEFAULT 0.5;
        `);
        console.log('[PostgreSQL] Motion Text & Transitions migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Motion Text migration:', err.message);
      }
    };
    migrateMotionTextAndTransitions();

    // Finishing Pass Fase 1: Word timings, caption_mode, finishing_template, loudness_target & RE transition parity
    const migrateFinishingPassPhase1 = async () => {
      try {
        await pool.query(`
          ALTER TABLE tts_studio_clips
            ADD COLUMN IF NOT EXISTS word_timings_json TEXT,
            ADD COLUMN IF NOT EXISTS word_timings_source TEXT;
          ALTER TABLE pillar_campaigns
            ADD COLUMN IF NOT EXISTS caption_mode TEXT,
            ADD COLUMN IF NOT EXISTS finishing_template TEXT DEFAULT 'none',
            ADD COLUMN IF NOT EXISTS loudness_target DOUBLE PRECISION DEFAULT -14;
          ALTER TABLE re_campaigns
            ADD COLUMN IF NOT EXISTS caption_mode TEXT,
            ADD COLUMN IF NOT EXISTS finishing_template TEXT DEFAULT 'none',
            ADD COLUMN IF NOT EXISTS loudness_target DOUBLE PRECISION DEFAULT -14,
            ADD COLUMN IF NOT EXISTS enable_motion_text INTEGER DEFAULT 1,
            ADD COLUMN IF NOT EXISTS motion_text_style TEXT DEFAULT 'floating_white_yellow',
            ADD COLUMN IF NOT EXISTS motion_text_position TEXT DEFAULT 'bottom',
            ADD COLUMN IF NOT EXISTS video_transition TEXT DEFAULT 'cut',
            ADD COLUMN IF NOT EXISTS transition_duration DOUBLE PRECISION DEFAULT 0.5;
        `);
        console.log('[PostgreSQL] Finishing Pass Phase 1 columns migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Finishing Pass Phase 1:', err.message);
      }
    };
    migrateFinishingPassPhase1();

    // VO Narration Upgrade (Fase V0-V5): Flags, Content Planner Payload, Quality Score, & Product Data Fields
    const migrateVoNarrationUpgrade = async () => {
      const statements = [
        { table: 'pillar_campaigns', sql: `ALTER TABLE pillar_campaigns ADD COLUMN IF NOT EXISTS vo_content_contract TEXT DEFAULT 'off'` },
        { table: 'pillar_campaigns', sql: `ALTER TABLE pillar_campaigns ADD COLUMN IF NOT EXISTS vo_quality_gate TEXT DEFAULT 'off'` },
        { table: 're_campaigns', sql: `ALTER TABLE re_campaigns ADD COLUMN IF NOT EXISTS vo_content_contract TEXT DEFAULT 'off'` },
        { table: 're_campaigns', sql: `ALTER TABLE re_campaigns ADD COLUMN IF NOT EXISTS vo_quality_gate TEXT DEFAULT 'off'` },
        { table: 'pillar_campaign_items', sql: `ALTER TABLE pillar_campaign_items ADD COLUMN IF NOT EXISTS vo_quality_score_json JSONB` },
        { table: 'pillar_campaign_items', sql: `ALTER TABLE pillar_campaign_items ADD COLUMN IF NOT EXISTS vo_quality_status TEXT` },
        { table: 're_multiplier_tasks', sql: `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS vo_content_contract TEXT DEFAULT 'off'` },
        { table: 're_multiplier_tasks', sql: `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS vo_quality_gate TEXT DEFAULT 'off'` },
        { table: 're_multiplier_tasks', sql: `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS vo_quality_score_json JSONB` },
        { table: 're_multiplier_tasks', sql: `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS vo_quality_status TEXT` },
        { table: 'content_planner_rows', sql: `ALTER TABLE content_planner_rows ADD COLUMN IF NOT EXISTS content_payload_json JSONB` },
        { table: 'content_planner_rows', sql: `ALTER TABLE content_planner_rows ADD COLUMN IF NOT EXISTS content_contract_json JSONB` },
        { table: 'product_extractions', sql: `ALTER TABLE product_extractions ADD COLUMN IF NOT EXISTS cara_pakai TEXT` },
        { table: 'product_extractions', sql: `ALTER TABLE product_extractions ADD COLUMN IF NOT EXISTS takaran_label TEXT` },
        { table: 'product_extractions', sql: `ALTER TABLE product_extractions ADD COLUMN IF NOT EXISTS penyimpanan TEXT` },
        { table: 'product_extractions', sql: `ALTER TABLE product_extractions ADD COLUMN IF NOT EXISTS rasa_tekstur TEXT` },
        { table: 'product_extractions', sql: `ALTER TABLE product_extractions ADD COLUMN IF NOT EXISTS fakta_produksi TEXT` }
      ];
      try {
        const relRes = await pool.query(`
          SELECT c.relname, c.relkind FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = current_schema()
            AND c.relname IN ('pillar_campaigns', 're_campaigns', 'pillar_campaign_items', 're_multiplier_tasks', 'content_planner_rows', 'product_extractions')
        `);
        const relKinds = Object.fromEntries((relRes.rows || []).map(r => [r.relname, r.relkind]));
        for (const stmt of statements) {
          if (relKinds[stmt.table] && relKinds[stmt.table] !== 'r') continue;
          try {
            await pool.query(stmt.sql);
          } catch (stmtErr) {
            console.warn('[PostgreSQL Auto-Migration Safe Warning] VO Narration Upgrade:', stmtErr.message);
          }
        }
        console.log('[PostgreSQL] VO Narration Upgrade columns migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] VO Narration Upgrade:', err.message);
      }
    };
    migrateVoNarrationUpgrade();

    // Audio Engine Mode / Tanpa VO (no_vo) support on Pillar & RE Campaigns
    const migrateNoVoAudioColumns = async () => {
      const statements = [
        { table: 'pillar_campaigns', sql: `ALTER TABLE pillar_campaigns ADD COLUMN IF NOT EXISTS audio_engine_mode TEXT DEFAULT 'minimax_tts'` },
        { table: 'pillar_campaigns', sql: `ALTER TABLE pillar_campaigns ADD COLUMN IF NOT EXISTS no_vo_audio_bed TEXT DEFAULT 'native_sfx_ambience'` },
        { table: 'pillar_campaigns', sql: `ALTER TABLE pillar_campaigns ADD COLUMN IF NOT EXISTS on_screen_text_mode TEXT DEFAULT 'short_caption_overlay'` },
        { table: 'pillar_campaigns', sql: `ALTER TABLE pillar_campaigns ADD COLUMN IF NOT EXISTS google_voice_persona TEXT DEFAULT 'Kore'` },
        { table: 'pillar_campaigns', sql: `ALTER TABLE pillar_campaigns ADD COLUMN IF NOT EXISTS enable_native_sfx INTEGER DEFAULT 1` },
        { table: 'pillar_campaigns', sql: `ALTER TABLE pillar_campaigns ADD COLUMN IF NOT EXISTS enable_native_ambience INTEGER DEFAULT 1` },
        { table: 'pillar_campaigns', sql: `ALTER TABLE pillar_campaigns ADD COLUMN IF NOT EXISTS anti_music_guardrail INTEGER DEFAULT 1` },
        { table: 're_campaigns', sql: `ALTER TABLE re_campaigns ADD COLUMN IF NOT EXISTS audio_engine_mode TEXT DEFAULT 'minimax_tts'` },
        { table: 're_campaigns', sql: `ALTER TABLE re_campaigns ADD COLUMN IF NOT EXISTS no_vo_audio_bed TEXT DEFAULT 'native_sfx_ambience'` },
        { table: 're_campaigns', sql: `ALTER TABLE re_campaigns ADD COLUMN IF NOT EXISTS on_screen_text_mode TEXT DEFAULT 'short_caption_overlay'` },
        { table: 're_multiplier_tasks', sql: `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS failed_stage TEXT` }
      ];
      try {
        const relRes = await pool.query(`
          SELECT c.relname, c.relkind FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = current_schema()
            AND c.relname IN ('pillar_campaigns', 're_campaigns', 're_multiplier_tasks')
        `);
        const relKinds = Object.fromEntries((relRes.rows || []).map(r => [r.relname, r.relkind]));
        for (const stmt of statements) {
          if (relKinds[stmt.table] && relKinds[stmt.table] !== 'r') continue;
          try {
            await pool.query(stmt.sql);
          } catch (stmtErr) {
            console.warn('[PostgreSQL Auto-Migration Safe Warning] No-VO Audio Columns:', stmtErr.message);
          }
        }
        console.log('[PostgreSQL] No-VO Audio Engine columns migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] No-VO Audio Columns:', err.message);
      }
    };
    pendingSchemaMigrationsPromise = migrateNoVoAudioColumns();

    pool.query(`
      ALTER TABLE pillar_campaigns
        ADD COLUMN IF NOT EXISTS target_demographic TEXT,
        ADD COLUMN IF NOT EXISTS target_demographic_custom TEXT,
        ADD COLUMN IF NOT EXISTS clip_duration INTEGER DEFAULT 8;
      ALTER TABLE re_campaigns
        ADD COLUMN IF NOT EXISTS clip_duration INTEGER DEFAULT 8;
      ALTER TABLE sheets_campaigns
        ADD COLUMN IF NOT EXISTS clip_duration INTEGER DEFAULT 8;
      ALTER TABLE recipe_campaigns
        ADD COLUMN IF NOT EXISTS clip_duration INTEGER DEFAULT 8,
        ADD COLUMN IF NOT EXISTS aspect_ratio TEXT DEFAULT '9:16',
        ADD COLUMN IF NOT EXISTS tenant_id TEXT DEFAULT 'default_tenant';
      ALTER TABLE recipe_items
        ADD COLUMN IF NOT EXISTS tenant_id TEXT DEFAULT 'default_tenant';
      CREATE INDEX IF NOT EXISTS idx_recipe_campaigns_tenant ON recipe_campaigns (tenant_id);
      CREATE INDEX IF NOT EXISTS idx_recipe_items_tenant ON recipe_items (tenant_id);
    `).catch(err => {
      console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi demographic, clip_duration & recipe tenant_id:', err.message);
    });

    const migrateOperatorJobs = async () => {
      try {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS operator_jobs (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            idempotency_key TEXT NOT NULL,
            request_hash TEXT NOT NULL,
            request_json TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'queued',
            current_stage TEXT NOT NULL DEFAULT 'queued',
            planner_id TEXT,
            campaign_id TEXT,
            result_json TEXT,
            error_code TEXT,
            error_message TEXT,
            locked_at TIMESTAMP,
            locked_by TEXT,
            next_attempt_at TIMESTAMP,
            attempt_count INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await pool.query(`ALTER TABLE operator_jobs ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMP;`);
        await pool.query(`
          CREATE UNIQUE INDEX IF NOT EXISTS operator_jobs_tenant_idempotency_uq
          ON operator_jobs (tenant_id, idempotency_key);
        `);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS operator_job_events (
            id BIGSERIAL PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            job_id TEXT NOT NULL REFERENCES operator_jobs(id) ON DELETE CASCADE,
            event_type TEXT NOT NULL,
            event_json TEXT,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await pool.query(`
          CREATE INDEX IF NOT EXISTS operator_job_events_job_idx
          ON operator_job_events (tenant_id, job_id, created_at);
        `);
        console.log('[PostgreSQL] Operator jobs migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Operator API:', err.message);
      }
    };
    migrateOperatorJobs();

    const migrateContentAutomations = async () => {
      let migrationClient;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_content_automations_v1'));`);
        await migrationClient.query(`
          CREATE TABLE IF NOT EXISTS content_automation_schedules (
            id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default_tenant', name TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'paused', timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
            frequency TEXT NOT NULL, schedule_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            operator_request_json JSONB NOT NULL, missed_run_policy TEXT NOT NULL DEFAULT 'skip',
            grace_minutes INTEGER NOT NULL DEFAULT 60, next_run_at TIMESTAMPTZ, last_run_at TIMESTAMPTZ,
            created_by TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS content_automation_due_idx
            ON content_automation_schedules(status, next_run_at) WHERE status = 'active';
          CREATE TABLE IF NOT EXISTS content_automation_runs (
            id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            schedule_id TEXT NOT NULL REFERENCES content_automation_schedules(id) ON DELETE CASCADE,
            scheduled_for TIMESTAMPTZ NOT NULL, idempotency_key TEXT NOT NULL,
            operator_job_id TEXT REFERENCES operator_jobs(id) ON DELETE SET NULL,
            status TEXT NOT NULL DEFAULT 'queued', attempt_count INTEGER NOT NULL DEFAULT 0,
            error_code TEXT, error_message TEXT, started_at TIMESTAMPTZ, completed_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(tenant_id, schedule_id, scheduled_for), UNIQUE(tenant_id, idempotency_key)
          );
          CREATE INDEX IF NOT EXISTS content_automation_runs_schedule_idx
            ON content_automation_runs(tenant_id, schedule_id, created_at DESC);
          CREATE TABLE IF NOT EXISTS content_automation_notifications (
            id BIGSERIAL PRIMARY KEY, tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            run_id TEXT NOT NULL REFERENCES content_automation_runs(id) ON DELETE CASCADE,
            type TEXT NOT NULL, title TEXT NOT NULL, message TEXT, action_url TEXT,
            read_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(tenant_id, run_id, type)
          );
          ALTER TABLE content_automation_schedules
            ADD COLUMN IF NOT EXISTS max_catch_up_runs INTEGER NOT NULL DEFAULT 3,
            ADD COLUMN IF NOT EXISTS retry_policy_json JSONB NOT NULL DEFAULT '{"max_attempts":3,"base_seconds":60,"max_seconds":900}'::jsonb,
            ADD COLUMN IF NOT EXISTS consecutive_failure_count INTEGER NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS auto_pause_threshold INTEGER NOT NULL DEFAULT 5,
            ADD COLUMN IF NOT EXISTS campaign_kind TEXT NOT NULL DEFAULT 'brand_editorial',
            ADD COLUMN IF NOT EXISTS brand_profile_id TEXT,
            ADD COLUMN IF NOT EXISTS product_id TEXT,
            ADD COLUMN IF NOT EXISTS brand_product_id TEXT,
            ADD COLUMN IF NOT EXISTS execution_mode TEXT NOT NULL DEFAULT 'recurring';
          CREATE INDEX IF NOT EXISTS content_automation_schedule_product_idx
            ON content_automation_schedules(tenant_id,campaign_kind,product_id) WHERE status<>'archived';
          ALTER TABLE content_automation_runs
            ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS failure_class TEXT,
            ADD COLUMN IF NOT EXISTS skip_reason TEXT,
            ADD COLUMN IF NOT EXISTS campaign_kind TEXT NOT NULL DEFAULT 'brand_editorial',
            ADD COLUMN IF NOT EXISTS product_snapshot_json JSONB,
            ADD COLUMN IF NOT EXISTS review_revision TEXT,
            ADD COLUMN IF NOT EXISTS approved_item_count INTEGER NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS total_item_count INTEGER NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS contentflow_synced_count INTEGER NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS request_sha256 TEXT;
          CREATE INDEX IF NOT EXISTS content_automation_retry_idx
            ON content_automation_runs(status, next_attempt_at) WHERE status = 'retry_wait';
          CREATE TABLE IF NOT EXISTS content_automation_audit_events (
            id BIGSERIAL PRIMARY KEY, tenant_id TEXT NOT NULL, actor_id TEXT,
            event_type TEXT NOT NULL, schedule_id TEXT, run_id TEXT,
            event_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS content_automation_audit_tenant_idx
            ON content_automation_audit_events(tenant_id, created_at DESC);
          CREATE TABLE IF NOT EXISTS content_automation_notification_preferences (
            tenant_id TEXT PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT FALSE,
            channel TEXT NOT NULL DEFAULT 'telegram', chat_id TEXT,
            bot_token_ciphertext TEXT, events_json JSONB NOT NULL DEFAULT '["awaiting_approval","failed","auto_paused","missed_run"]'::jsonb,
            quiet_start TEXT, quiet_end TEXT, timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
            updated_by TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          CREATE TABLE IF NOT EXISTS content_automation_notification_outbox (
            id BIGSERIAL PRIMARY KEY, tenant_id TEXT NOT NULL,
            run_id TEXT REFERENCES content_automation_runs(id) ON DELETE CASCADE,
            schedule_id TEXT REFERENCES content_automation_schedules(id) ON DELETE CASCADE,
            event_key TEXT NOT NULL, channel TEXT NOT NULL, event_type TEXT NOT NULL,
            payload_json JSONB NOT NULL DEFAULT '{}'::jsonb, status TEXT NOT NULL DEFAULT 'queued',
            attempt_count INTEGER NOT NULL DEFAULT 0, next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            locked_at TIMESTAMPTZ, locked_by TEXT, provider_message_id TEXT,
            last_error TEXT, sent_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(tenant_id,event_key,channel)
          );
          CREATE INDEX IF NOT EXISTS content_automation_outbox_due_idx
            ON content_automation_notification_outbox(status,next_attempt_at) WHERE status IN('queued','retry_wait');
        `);
        console.log('[PostgreSQL] Content automation migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Content Automations:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_content_automations_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };
    migrateContentAutomations();

    const migrateBrandTelegramNotifications = async () => {
      let migrationClient;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_brand_telegram_notifications_v1'));`);
        await migrationClient.query(`
          CREATE TABLE IF NOT EXISTS brand_notification_preferences (
            id BIGSERIAL PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            brand_id TEXT NOT NULL,
            enabled BOOLEAN NOT NULL DEFAULT FALSE,
            channel TEXT NOT NULL DEFAULT 'telegram',
            chat_id TEXT,
            message_thread_id INTEGER,
            events_json JSONB NOT NULL DEFAULT '["production_and_schedule","production_failed","awaiting_approval","publish_succeeded","publish_failed"]'::jsonb,
            quiet_start TEXT,
            quiet_end TEXT,
            bypass_quiet_for_errors BOOLEAN NOT NULL DEFAULT TRUE,
            timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
            updated_by TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(tenant_id, brand_id, channel)
          );
          CREATE TABLE IF NOT EXISTS studio_notification_outbox (
            id BIGSERIAL PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            brand_id TEXT,
            source_module TEXT NOT NULL,
            entity_id TEXT,
            event_key TEXT NOT NULL,
            channel TEXT NOT NULL DEFAULT 'telegram',
            event_type TEXT NOT NULL,
            chat_id TEXT NOT NULL,
            message_thread_id INTEGER,
            bot_token_ciphertext TEXT NOT NULL,
            payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            status TEXT NOT NULL DEFAULT 'queued',
            attempt_count INTEGER NOT NULL DEFAULT 0,
            next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            locked_at TIMESTAMPTZ,
            locked_by TEXT,
            provider_message_id TEXT,
            last_error TEXT,
            sent_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(tenant_id, event_key, channel)
          );
          CREATE INDEX IF NOT EXISTS studio_notification_outbox_due_idx
            ON studio_notification_outbox(status, next_attempt_at)
            WHERE status IN ('queued', 'retry_wait');
        `);
        console.log('[PostgreSQL] Brand Telegram notifications migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Brand Telegram Notifications:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_brand_telegram_notifications_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };
    migrateBrandTelegramNotifications();

    const migrateTenantControlPlane = async () => {
      let migrationClient;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_tenant_control_plane_v1'));`);
        await pool.query(`
          ALTER TABLE tenants
            ADD COLUMN IF NOT EXISTS slug TEXT,
            ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
            ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
            ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;
        `);
        await pool.query(`UPDATE tenants SET slug = LOWER(REGEXP_REPLACE(id, '[^a-zA-Z0-9]+', '-', 'g')) WHERE slug IS NULL;`);
        await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS tenants_slug_uq ON tenants (slug);`);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS tenant_audit_events (
            id BIGSERIAL PRIMARY KEY,
            actor_user_id TEXT,
            tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
            event_type TEXT NOT NULL,
            event_json TEXT,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS operator_credentials (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            token_hash TEXT UNIQUE NOT NULL,
            scopes TEXT NOT NULL DEFAULT 'content:create,content:read,content:approve',
            status TEXT NOT NULL DEFAULT 'active',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await pool.query(`
          ALTER TABLE operator_credentials
            ADD COLUMN IF NOT EXISTS allowed_tenant_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
            ADD COLUMN IF NOT EXISTS allowed_tools_json JSONB,
            ADD COLUMN IF NOT EXISTS allowed_brand_ids_json JSONB,
            ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP,
            ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMP,
            ADD COLUMN IF NOT EXISTS notes TEXT;
        `);
        await pool.query(`CREATE INDEX IF NOT EXISTS users_tenant_idx ON users (tenant_id);`);

        await pool.query(`CREATE SEQUENCE IF NOT EXISTS gemini_api_keys_id_seq;`);
        await pool.query(`ALTER TABLE gemini_api_keys ALTER COLUMN id SET DEFAULT nextval('gemini_api_keys_id_seq');`);
        await pool.query(`SELECT setval('gemini_api_keys_id_seq', GREATEST(COALESCE((SELECT MAX(id) FROM gemini_api_keys), 0) + 1, 1), false);`);
        await pool.query(`
          DO $$
          DECLARE constraint_name TEXT;
          BEGIN
            FOR constraint_name IN
              SELECT c.conname
              FROM pg_constraint c
              JOIN pg_class t ON t.oid = c.conrelid
              WHERE t.relname = 'gemini_api_keys'
                AND c.contype = 'u'
                AND pg_get_constraintdef(c.oid) = 'UNIQUE (api_key)'
            LOOP
              EXECUTE format('ALTER TABLE gemini_api_keys DROP CONSTRAINT %I', constraint_name);
            END LOOP;
          END $$;
        `);
        await pool.query(`DROP INDEX IF EXISTS gemini_api_keys_api_key_key;`);
        await pool.query(`
          DO $$
          DECLARE index_name TEXT;
          BEGIN
            FOR index_name IN
              SELECT idx.relname
              FROM pg_index i
              JOIN pg_class idx ON idx.oid = i.indexrelid
              JOIN pg_class tbl ON tbl.oid = i.indrelid
              WHERE tbl.relname = 'gemini_api_keys'
                AND i.indisunique
                AND pg_get_indexdef(i.indexrelid) ~ '\\(api_key\\)$'
                AND NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conindid = i.indexrelid)
            LOOP
              EXECUTE format('DROP INDEX IF EXISTS %I', index_name);
            END LOOP;
          END $$;
        `);
        await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS gemini_api_keys_tenant_api_key_uq ON gemini_api_keys (tenant_id, api_key);`);

        // K7.10: Split Gemini API key daily usage per (date, key_id, model_name)
        await migrationClient.query(`
          ALTER TABLE api_key_usages
          ADD COLUMN IF NOT EXISTS model_name TEXT NOT NULL DEFAULT 'gemini-3.6-flash';
        `);
        await migrationClient.query(`
          DO $$
          DECLARE constraint_name TEXT;
          DECLARE idx_name TEXT;
          BEGIN
            FOR constraint_name IN
              SELECT c.conname
              FROM pg_constraint c
              JOIN pg_class t ON t.oid = c.conrelid
              WHERE t.relname = 'api_key_usages'
                AND pg_table_is_visible(t.oid)
                AND c.contype IN ('p', 'u')
                AND pg_get_constraintdef(c.oid) !~ 'model_name'
            LOOP
              EXECUTE format('ALTER TABLE api_key_usages DROP CONSTRAINT IF EXISTS %I', constraint_name);
            END LOOP;
            FOR idx_name IN
              SELECT idx.relname
              FROM pg_index i
              JOIN pg_class idx ON idx.oid = i.indexrelid
              JOIN pg_class tbl ON tbl.oid = i.indrelid
              WHERE tbl.relname = 'api_key_usages'
                AND pg_table_is_visible(tbl.oid)
                AND i.indisunique
                AND pg_get_indexdef(i.indexrelid) !~ 'model_name'
                AND NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conindid = i.indexrelid)
            LOOP
              EXECUTE format('DROP INDEX IF EXISTS %I', idx_name);
            END LOOP;
          END $$;
        `);
        await migrationClient.query(`CREATE UNIQUE INDEX IF NOT EXISTS api_key_usages_date_key_model_uq ON api_key_usages (date, key_id, model_name);`);
        console.log('[PostgreSQL] Tenant control-plane and Gemini key pool migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi tenant control-plane:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_tenant_control_plane_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };
    migrateTenantControlPlane();

    const migratePillarCampaignIntegrity = async () => {
      let migrationClient;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_pillar_campaign_integrity_v1'));`);
        await migrationClient.query(`CREATE SEQUENCE IF NOT EXISTS pillar_campaign_items_id_seq;`);
        await migrationClient.query(`ALTER TABLE pillar_campaign_items ALTER COLUMN id SET DEFAULT nextval('pillar_campaign_items_id_seq');`);
        await migrationClient.query(`SELECT setval('pillar_campaign_items_id_seq', GREATEST(COALESCE((SELECT MAX(id) FROM pillar_campaign_items), 0) + 1, 1), false);`);
        await migrationClient.query(`CREATE SEQUENCE IF NOT EXISTS re_campaign_items_id_seq;`);
        await migrationClient.query(`ALTER TABLE re_campaign_items ALTER COLUMN id SET DEFAULT nextval('re_campaign_items_id_seq');`);
        await migrationClient.query(`SELECT setval('re_campaign_items_id_seq', GREATEST(COALESCE((SELECT MAX(id) FROM re_campaign_items), 0) + 1, 1), false);`);
        await migrationClient.query(`CREATE SEQUENCE IF NOT EXISTS bridge_injector_items_id_seq;`);
        await migrationClient.query(`ALTER TABLE bridge_injector_items ALTER COLUMN id SET DEFAULT nextval('bridge_injector_items_id_seq');`);
        await migrationClient.query(`SELECT setval('bridge_injector_items_id_seq', GREATEST(COALESCE((SELECT MAX(id) FROM bridge_injector_items), 0) + 1, 1), false);`);
        await migrationClient.query(`
          ALTER TABLE pillar_campaigns
            ADD COLUMN IF NOT EXISTS account_name TEXT,
            ADD COLUMN IF NOT EXISTS source_planner_id TEXT,
            ADD COLUMN IF NOT EXISTS ai_directive TEXT,
            ADD COLUMN IF NOT EXISTS mandatory_outro_line TEXT,
            ADD COLUMN IF NOT EXISTS bridge_segments TEXT;
        `);
        await migrationClient.query(`CREATE INDEX IF NOT EXISTS pillar_campaigns_source_planner_idx ON pillar_campaigns (tenant_id, source_planner_id);`);
        await migrationClient.query(`CREATE INDEX IF NOT EXISTS pillar_campaign_items_campaign_idx ON pillar_campaign_items (campaign_id, id);`);
        await migrationClient.query(`
          ALTER TABLE pillar_campaigns
            ADD COLUMN IF NOT EXISTS approval_mode TEXT NOT NULL DEFAULT 'creative',
            ADD COLUMN IF NOT EXISTS auto_sync_contentflow BOOLEAN NOT NULL DEFAULT FALSE,
            ADD COLUMN IF NOT EXISTS enable_motion_text INTEGER DEFAULT 1,
            ADD COLUMN IF NOT EXISTS motion_text_style TEXT DEFAULT 'floating_white_yellow',
            ADD COLUMN IF NOT EXISTS motion_text_position TEXT DEFAULT 'bottom',
            ADD COLUMN IF NOT EXISTS motion_hook_effect TEXT DEFAULT 'pop_bounce',
            ADD COLUMN IF NOT EXISTS motion_story_effect TEXT DEFAULT 'typewriter',
            ADD COLUMN IF NOT EXISTS motion_cta_effect TEXT DEFAULT 'pop_bounce',
            ADD COLUMN IF NOT EXISTS video_transition TEXT DEFAULT 'fade',
            ADD COLUMN IF NOT EXISTS transition_duration DOUBLE PRECISION DEFAULT 0.5;
          ALTER TABLE pillar_campaign_items
            ADD COLUMN IF NOT EXISTS start_frame_status TEXT NOT NULL DEFAULT 'pending',
            ADD COLUMN IF NOT EXISTS start_frame_revision INTEGER NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS start_frame_expected_count INTEGER NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS start_frame_completed_count INTEGER NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS review_revision TEXT,
            ADD COLUMN IF NOT EXISTS approved_revision TEXT,
            ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS approved_by TEXT,
            ADD COLUMN IF NOT EXISTS contentflow_sync_status TEXT NOT NULL DEFAULT 'pending',
            ADD COLUMN IF NOT EXISTS contentflow_sync_attempts INTEGER NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS contentflow_synced_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS contentflow_item_id TEXT,
            ADD COLUMN IF NOT EXISTS contentflow_error TEXT,
            ADD COLUMN IF NOT EXISTS review_state TEXT NOT NULL DEFAULT 'draft',
            ADD COLUMN IF NOT EXISTS review_reason TEXT,
            ADD COLUMN IF NOT EXISTS review_actor_id TEXT,
            ADD COLUMN IF NOT EXISTS review_state_updated_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS generation_progress TEXT;
          CREATE TABLE IF NOT EXISTS pillar_campaign_item_assets (
            id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, campaign_id TEXT NOT NULL,
            campaign_item_id TEXT NOT NULL, clip_index INTEGER NOT NULL,
            asset_type TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'pending', provider_task_id TEXT,
            local_path TEXT, vault_url TEXT, checksum TEXT, error_message TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(tenant_id,campaign_item_id,clip_index,asset_type,revision)
          );
          CREATE INDEX IF NOT EXISTS pillar_campaign_item_assets_lookup_idx
            ON pillar_campaign_item_assets(tenant_id,campaign_item_id,asset_type,status);
        `);
        await migrationClient.query(`
          ALTER TABLE pillar_campaign_item_assets
            ADD COLUMN IF NOT EXISTS attempt_count INTEGER NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS last_error_code TEXT,
            ADD COLUMN IF NOT EXISTS last_error_message TEXT,
            ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS lease_owner TEXT,
            ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS request_json JSONB,
            ADD COLUMN IF NOT EXISTS reference_critical BOOLEAN NOT NULL DEFAULT FALSE;
          CREATE INDEX IF NOT EXISTS pillar_campaign_item_assets_claim_idx
            ON pillar_campaign_item_assets(tenant_id,status,next_attempt_at,lease_expires_at,created_at);
          CREATE INDEX IF NOT EXISTS pillar_campaign_item_assets_isolation_idx
            ON pillar_campaign_item_assets(tenant_id,campaign_item_id,reference_critical,status,next_attempt_at);
          CREATE TABLE IF NOT EXISTS opc_start_frame_request_audits (
            id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, campaign_id TEXT NOT NULL,
            campaign_item_id TEXT NOT NULL, clip_index INTEGER NOT NULL, origin TEXT NOT NULL,
            requires_product_reference BOOLEAN NOT NULL, requirement_reason TEXT,
            reference_count INTEGER NOT NULL DEFAULT 0, reference_source_field TEXT,
            reference_sha256 TEXT, prompt_sha256 TEXT NOT NULL, request_fingerprint TEXT NOT NULL,
            provider_task_id TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS opc_start_frame_request_audits_lookup_idx
            ON opc_start_frame_request_audits(tenant_id,campaign_id,campaign_item_id,clip_index,created_at DESC);
          CREATE TABLE IF NOT EXISTS glabs_image_lane_leases (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            lane_key TEXT NOT NULL,
            mode TEXT NOT NULL CHECK (mode IN ('shared', 'exclusive')),
            owner_kind TEXT NOT NULL,
            owner_id TEXT NOT NULL,
            campaign_id TEXT,
            campaign_item_id TEXT,
            asset_id TEXT,
            provider_task_id TEXT,
            status TEXT NOT NULL CHECK (status IN ('waiting', 'active', 'released', 'expired')),
            requested_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            acquired_at TIMESTAMPTZ,
            heartbeat_at TIMESTAMPTZ,
            lease_expires_at TIMESTAMPTZ,
            released_at TIMESTAMPTZ,
            release_reason TEXT,
            UNIQUE (lane_key, owner_kind, owner_id)
          );
          CREATE INDEX IF NOT EXISTS glabs_image_lane_active_idx ON glabs_image_lane_leases (lane_key, status, lease_expires_at);
          CREATE INDEX IF NOT EXISTS glabs_image_lane_waiter_idx ON glabs_image_lane_leases (lane_key, status, requested_at);
          CREATE TABLE IF NOT EXISTS glabs_image_lane_submit_gates (
            lane_key TEXT PRIMARY KEY,
            last_submit_at TIMESTAMPTZ,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );

          UPDATE glabs_image_lane_leases
          SET status = 'expired', released_at = CURRENT_TIMESTAMP, release_reason = 'wait_abandoned_startup_cleanup'
          WHERE status = 'waiting' AND requested_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes';

          ALTER TABLE pillar_campaign_item_assets
            ADD COLUMN IF NOT EXISTS lane_key TEXT,
            ADD COLUMN IF NOT EXISTS lane_mode TEXT,
            ADD COLUMN IF NOT EXISTS lane_lease_id TEXT,
            ADD COLUMN IF NOT EXISTS provider_submitted_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS download_completed_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS superseded_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS last_error_code TEXT,
            ADD COLUMN IF NOT EXISTS last_error_message TEXT;

          ALTER TABLE opc_start_frame_request_audits
            ADD COLUMN IF NOT EXISTS reference_name TEXT,
            ADD COLUMN IF NOT EXISTS reference_position INTEGER,
            ADD COLUMN IF NOT EXISTS reference_mime_type TEXT,
            ADD COLUMN IF NOT EXISTS reference_byte_length INTEGER,
            ADD COLUMN IF NOT EXISTS requested_model TEXT,
            ADD COLUMN IF NOT EXISTS effective_model TEXT,
            ADD COLUMN IF NOT EXISTS lane_key TEXT,
            ADD COLUMN IF NOT EXISTS lane_mode TEXT,
            ADD COLUMN IF NOT EXISTS lane_wait_started_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS lane_acquired_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS sibling_active_count_at_submit INTEGER,
            ADD COLUMN IF NOT EXISTS lifecycle_status TEXT NOT NULL DEFAULT 'prepared',
            ADD COLUMN IF NOT EXISTS provider_submitted_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS provider_completed_at TIMESTAMPTZ;
          CREATE TABLE IF NOT EXISTS pillar_campaign_review_actions (
            id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, campaign_item_id TEXT NOT NULL,
            review_revision TEXT NOT NULL, action TEXT NOT NULL, idempotency_key TEXT NOT NULL,
            actor_id TEXT, reason TEXT, result_json JSONB,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(tenant_id,idempotency_key)
          );
          CREATE INDEX IF NOT EXISTS pillar_campaign_review_actions_item_idx
            ON pillar_campaign_review_actions(tenant_id,campaign_item_id,created_at DESC);
          CREATE TABLE IF NOT EXISTS pillar_campaign_stage_executions (
            id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, campaign_item_id TEXT NOT NULL,
            stage TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, idempotency_key TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending', provider_task_id TEXT,
            output_json JSONB, error_json JSONB, attempt_count INTEGER NOT NULL DEFAULT 0,
            lease_owner TEXT, lease_expires_at TIMESTAMPTZ, started_at TIMESTAMPTZ,
            completed_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(tenant_id,idempotency_key)
          );
          CREATE INDEX IF NOT EXISTS pillar_campaign_stage_executions_claim_idx
            ON pillar_campaign_stage_executions(tenant_id,status,lease_expires_at,created_at);
          INSERT INTO tenant_settings(tenant_id,setting_key,setting_value)
            SELECT id,'content_automation_product_campaign_enabled','true' FROM tenants
            ON CONFLICT(tenant_id,setting_key) DO NOTHING;
          INSERT INTO tenant_settings(tenant_id,setting_key,setting_value)
            SELECT id,'content_automation_product_campaign_pilot_enabled','false' FROM tenants
            ON CONFLICT(tenant_id,setting_key) DO NOTHING;
        `);
        await migrationClient.query(`
          ALTER TABLE re_campaigns
            ADD COLUMN IF NOT EXISTS ai_directive TEXT,
            ADD COLUMN IF NOT EXISTS mandatory_outro_line TEXT,
            ADD COLUMN IF NOT EXISTS generate_recipe INTEGER DEFAULT 0;
        `);
        await migrationClient.query(`CREATE SEQUENCE IF NOT EXISTS system_audit_logs_id_seq;`);
        await migrationClient.query(`ALTER TABLE system_audit_logs ALTER COLUMN id SET DEFAULT nextval('system_audit_logs_id_seq');`);
        await migrationClient.query(`SELECT setval('system_audit_logs_id_seq', GREATEST(COALESCE((SELECT MAX(id) FROM system_audit_logs), 0) + 1, 1), false);`);
        console.log('[PostgreSQL] Pillar campaign integrity migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi integritas OPC:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_pillar_campaign_integrity_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };
    migratePillarCampaignIntegrity();

    const migrateStrategicCampaignCols = async () => {
      let migrationClient;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_strategic_campaign_cols_v1'));`);
        await migrationClient.query(`
          ALTER TABLE strategic_campaigns
            ADD COLUMN IF NOT EXISTS brand_profile_id TEXT;
        `);
        console.log('[PostgreSQL] Strategic campaigns columns migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi strategic_campaigns:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_strategic_campaign_cols_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };
    migrateStrategicCampaignCols();

    const migrateBridgeCols = async () => {
      try {
        const schema = process.env.PG_SEARCH_PATH || 'public';
        // check if bridge_injector_campaigns table exists
        const tableCheck = await pool.query(`
          SELECT EXISTS (
            SELECT FROM information_schema.tables 
            WHERE table_schema = $1 
            AND table_name = 'bridge_injector_campaigns'
          );
        `, [schema]);
        
        if (tableCheck.rows[0].exists) {
          await pool.query(`ALTER TABLE bridge_injector_campaigns ADD COLUMN IF NOT EXISTS tenant_id TEXT DEFAULT 'default_tenant';`);
          await pool.query(`ALTER TABLE bridge_injector_campaigns ADD COLUMN IF NOT EXISTS account_name TEXT;`);
          await pool.query(`ALTER TABLE bridge_injector_campaigns ADD COLUMN IF NOT EXISTS paused_previous_status TEXT;`);
          await pool.query(`ALTER TABLE bridge_injector_campaigns ADD COLUMN IF NOT EXISTS voice_provider TEXT DEFAULT 'minimax';`);
          await pool.query(`ALTER TABLE bridge_injector_campaigns ADD COLUMN IF NOT EXISTS voice_persona TEXT DEFAULT 'Indonesian_casual_reporter_vv2';`);
        }
        
        const itemsCheck = await pool.query(`
          SELECT EXISTS (
            SELECT FROM information_schema.tables 
            WHERE table_schema = $1 
            AND table_name = 'bridge_injector_items'
          );
        `, [schema]);
        
        if (itemsCheck.rows[0].exists) {
          await pool.query(`ALTER TABLE bridge_injector_items ADD COLUMN IF NOT EXISTS account_name TEXT;`);
          await pool.query(`ALTER TABLE bridge_injector_items ADD COLUMN IF NOT EXISTS voice_provider TEXT DEFAULT 'minimax';`);
          await pool.query(`ALTER TABLE bridge_injector_items ADD COLUMN IF NOT EXISTS voice_persona TEXT DEFAULT 'Indonesian_casual_reporter_vv2';`);
          await pool.query(`ALTER TABLE bridge_injector_items ADD COLUMN IF NOT EXISTS original_clip1_filename TEXT;`);
          await pool.query(`ALTER TABLE bridge_injector_items ADD COLUMN IF NOT EXISTS nextcloud_url TEXT;`);
          await pool.query(`ALTER TABLE bridge_injector_items ADD COLUMN IF NOT EXISTS original_voiceover TEXT;`);
          await pool.query(`ALTER TABLE bridge_injector_items ADD COLUMN IF NOT EXISTS tiktok_safe_voiceover TEXT;`);
          await pool.query(`ALTER TABLE bridge_injector_items ADD COLUMN IF NOT EXISTS compliance_status TEXT DEFAULT 'pending';`);
          await pool.query(`ALTER TABLE bridge_injector_items ADD COLUMN IF NOT EXISTS compliance_score TEXT DEFAULT 'low';`);
          await pool.query(`ALTER TABLE bridge_injector_items ADD COLUMN IF NOT EXISTS compliance_log_json TEXT;`);
          await pool.query(`ALTER TABLE bridge_injector_items ADD COLUMN IF NOT EXISTS selected_vo_version TEXT DEFAULT 'original';`);
        }
        console.log('[PostgreSQL Staging] Auto-migration check completed for bridge_injector tables.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi kolom bridge_injector:', err.message);
      }
    };
    migrateBridgeCols();

    const bpNewCols = [
      'storage_provider TEXT',
      'nextcloud_target_folder TEXT',
      'drive_target_folder TEXT',
      'drive_glabs_folder_id TEXT',
      'webhook_host TEXT',
      'webhook_port TEXT',
      'webhook_api_key TEXT',
      'logo_url TEXT',
      'brand_color TEXT',
      'brand_tagline TEXT',
      'default_cta_tiktok TEXT',
      'tiktok_cta_mode TEXT',
      'default_cta_facebook TEXT',
      'default_cta_youtube TEXT',
      'safety_notice_text TEXT',
      'presenter_name TEXT',
      'presenter_role TEXT',
      'brand_location TEXT'
    ];
    for (const col of bpNewCols) {
      const [name, type] = col.split(' ');
      pool.query(`ALTER TABLE brand_profiles ADD COLUMN IF NOT EXISTS ${name} ${type};`).catch(err => {
        console.warn(`[PostgreSQL Auto-Migration Warning] Gagal memeriksa/menambahkan kolom ${name}:`, err.message);
      });
    }
    pool.query(`
      ALTER TABLE brand_profiles
        ADD COLUMN IF NOT EXISTS editorial_brand_context TEXT,
        ADD COLUMN IF NOT EXISTS editorial_content_goal TEXT,
        ADD COLUMN IF NOT EXISTS editorial_content_pillars_json TEXT DEFAULT '[]'
    `).then(() => pool.query(`
      UPDATE brand_profiles
      SET editorial_content_pillars_json='[]'
      WHERE editorial_content_pillars_json IS NULL
    `)).catch(err => {
      console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi default Brand Editorial:', err.message);
    });

    pool.query(`
      CREATE TABLE IF NOT EXISTS glabs_task_routes (
        task_id TEXT PRIMARY KEY,
        host TEXT NOT NULL,
        port TEXT NOT NULL,
        api_key TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `).catch(err => {
      console.warn('[PostgreSQL Auto-Migration Warning] Gagal membuat tabel glabs_task_routes:', err.message);
    });

    // Universe Platform (Tahap 3)
    const migrateUniversePlatform = async () => {
      const client = await pool.connect();
      try {
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_universe_platform_v1'))`);

        // universe_profiles
        await client.query(`
          CREATE TABLE IF NOT EXISTS universe_profiles (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            name TEXT NOT NULL,
            slug TEXT NOT NULL,
            premise TEXT,
            tone TEXT,
            knowledge_domain TEXT DEFAULT 'general',
            human_presence TEXT DEFAULT 'none',
            default_visual_style TEXT DEFAULT 'cinematic_3d_clay',
            default_aspect_ratio TEXT DEFAULT '9:16',
            default_scene_count INTEGER DEFAULT 7,
            default_scene_duration INTEGER DEFAULT 8,
            default_story_template TEXT DEFAULT 'pet_problem_solution_7beat',
            cta_personality TEXT,
            default_pillars_json JSONB DEFAULT '[]'::jsonb,
            rules_json JSONB DEFAULT '{}'::jsonb,
            negative_prompts_json JSONB DEFAULT '[]'::jsonb,
            style_reference_path TEXT,
            status TEXT DEFAULT 'active',
            version INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await client.query(`
          CREATE UNIQUE INDEX IF NOT EXISTS idx_universe_profiles_tenant_slug
            ON universe_profiles (tenant_id, slug);
        `);

        // universe_characters
        await client.query(`
          CREATE TABLE IF NOT EXISTS universe_characters (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            universe_id TEXT NOT NULL,
            name TEXT NOT NULL,
            character_key TEXT NOT NULL,
            species TEXT,
            breed TEXT,
            body_shape TEXT,
            fur_color TEXT,
            eye_color TEXT,
            wardrobe TEXT,
            personality TEXT,
            movement_style TEXT,
            relative_size TEXT DEFAULT 'medium',
            role TEXT DEFAULT 'supporting',
            canonical_prompt TEXT NOT NULL,
            forbidden_changes_json JSONB DEFAULT '[]'::jsonb,
            reference_image_path TEXT,
            version INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await client.query(`
          CREATE UNIQUE INDEX IF NOT EXISTS idx_universe_chars_univ_key
            ON universe_characters (universe_id, character_key);
        `);

        // universe_locations
        await client.query(`
          CREATE TABLE IF NOT EXISTS universe_locations (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            universe_id TEXT NOT NULL,
            name TEXT NOT NULL,
            location_key TEXT NOT NULL,
            visual_description TEXT,
            lighting_default TEXT,
            props TEXT,
            reference_image_path TEXT,
            version INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await client.query(`
          CREATE UNIQUE INDEX IF NOT EXISTS idx_universe_locs_univ_key
            ON universe_locations (universe_id, location_key);
        `);

        // universe_episodes
        await client.query(`
          CREATE TABLE IF NOT EXISTS universe_episodes (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            universe_id TEXT NOT NULL,
            planner_row_id TEXT,
            campaign_item_id TEXT,
            product_used TEXT,
            problem_used TEXT,
            main_character TEXT,
            supporting_characters TEXT,
            location TEXT,
            hook_keywords TEXT,
            resolution_pattern TEXT,
            cta_used TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_universe_episodes_univ
            ON universe_episodes (universe_id, tenant_id);
        `);

        console.log('[PostgreSQL] Universe Platform migration completed (4 tables created).');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Universe Platform:', err.message);
      } finally {
        await client.query(`SELECT pg_advisory_unlock(hashtext('makna_universe_platform_v1'))`).catch(() => {});
        client.release();
      }
    };
    migrateUniversePlatform();

    // Tahap 3.5: Human Claymation Universe Support
    const migrateUniversePlatformV2 = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_universe_v2_migration'));`);
        await client.query(`
          ALTER TABLE universe_profiles
            ADD COLUMN IF NOT EXISTS universe_type TEXT DEFAULT 'animal',
            ADD COLUMN IF NOT EXISTS depiction_policy TEXT,
            ADD COLUMN IF NOT EXISTS historical_period TEXT
        `);
        await client.query(`
          ALTER TABLE universe_characters
            ADD COLUMN IF NOT EXISTS depiction_mode TEXT DEFAULT 'normal',
            ADD COLUMN IF NOT EXISTS reference_type TEXT DEFAULT 'identity',
            ADD COLUMN IF NOT EXISTS historical_period TEXT
        `);
        await client.query(`
          ALTER TABLE universe_locations
            ADD COLUMN IF NOT EXISTS historical_period TEXT,
            ADD COLUMN IF NOT EXISTS reference_type TEXT DEFAULT 'location'
        `);
        await client.query(`
          ALTER TABLE users
          ADD COLUMN IF NOT EXISTS api_key TEXT,
          ADD COLUMN IF NOT EXISTS is_api_enabled INTEGER DEFAULT 0;
        `);
        console.log('[PostgreSQL] Universe Platform V2 migration completed (Tahap 3.5).');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Universe V2 migration:', err.message);
      } finally {
        if (client) { try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {} client.release(); }
      }
    };
    migrateUniversePlatformV2();

    const migrateProductPhotoPipeline = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_product_photo_pipeline_v1'));`);
        await client.query(`
          ALTER TABLE product_extractions
          ADD COLUMN IF NOT EXISTS page TEXT,
          ADD COLUMN IF NOT EXISTS packaging_status TEXT,
          ADD COLUMN IF NOT EXISTS packaging_notes TEXT,
          ADD COLUMN IF NOT EXISTS import_status TEXT DEFAULT 'completed',
          ADD COLUMN IF NOT EXISTS enrichment_status TEXT DEFAULT 'pending',
          ADD COLUMN IF NOT EXISTS photo_status TEXT DEFAULT 'approved',
          ADD COLUMN IF NOT EXISTS photo_provider TEXT,
          ADD COLUMN IF NOT EXISTS photo_task_id TEXT,
          ADD COLUMN IF NOT EXISTS photo_error TEXT,
          ADD COLUMN IF NOT EXISTS enrichment_error TEXT,
          ADD COLUMN IF NOT EXISTS enrichment_reviewed_at TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS photo_reviewed_at TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS normalized_source_url TEXT,
          ADD COLUMN IF NOT EXISTS raw_photo_sha256 TEXT,
          ADD COLUMN IF NOT EXISTS previous_clean_photo_url TEXT,
          ADD COLUMN IF NOT EXISTS photo_engine_request TEXT,
          ADD COLUMN IF NOT EXISTS photo_model TEXT,
          ADD COLUMN IF NOT EXISTS previous_photo_model TEXT,
          ADD COLUMN IF NOT EXISTS promo_role TEXT,
          ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP;
        `);
        await client.query(`CREATE INDEX IF NOT EXISTS idx_product_extractions_enrichment_status ON product_extractions(tenant_id, enrichment_status, created_at);`);
        await client.query(`CREATE INDEX IF NOT EXISTS idx_product_extractions_photo_status ON product_extractions(tenant_id, photo_status, created_at);`);
        await client.query(`CREATE INDEX IF NOT EXISTS idx_product_extractions_normalized_url ON product_extractions(tenant_id, normalized_source_url);`);
        await client.query(`CREATE INDEX IF NOT EXISTS idx_product_extractions_promo_role ON product_extractions(tenant_id, promo_role);`);
        await client.query(`UPDATE product_extractions SET packaging_status = CASE WHEN is_in_packaging = 1 THEN 'packaged' ELSE 'unpackaged' END WHERE packaging_status IS NULL;`);
        await client.query(`UPDATE product_extractions SET photo_task_id = glabs_task_id WHERE photo_task_id IS NULL AND glabs_task_id IS NOT NULL;`);

        await client.query(`
          CREATE TABLE IF NOT EXISTS blueprint_product_matches (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            deconstruct_asset_id TEXT NOT NULL REFERENCES re_deconstructed_assets(id) ON DELETE CASCADE,
            brand_profile_id TEXT NOT NULL,
            product_id TEXT NOT NULL REFERENCES product_extractions(id) ON DELETE CASCADE,
            promo_role TEXT NOT NULL,
            match_score INTEGER NOT NULL DEFAULT 0,
            match_reason TEXT,
            matched_keywords_json JSONB NOT NULL DEFAULT '[]'::jsonb,
            is_food_safe BOOLEAN NOT NULL DEFAULT TRUE,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await client.query(`
          CREATE UNIQUE INDEX IF NOT EXISTS idx_blueprint_product_matches_uniq
          ON blueprint_product_matches(tenant_id, deconstruct_asset_id, brand_profile_id, product_id);
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_blueprint_product_matches_lookup
          ON blueprint_product_matches(tenant_id, brand_profile_id, promo_role, is_food_safe, match_score DESC);
        `);
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Product Photo Pipeline migration:', err.message);
      } finally {
        if (client) { try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {} client.release(); }
      }
    };
    migrateProductPhotoPipeline();

    const migrateBrandProductAffiliateRouting = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_brand_product_affiliate_routing_v1'));`);

        // 1. brand_products
        await client.query(`
          CREATE TABLE IF NOT EXISTS brand_products (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            brand_profile_id TEXT NOT NULL,
            product_id TEXT NOT NULL,
            affiliate_link TEXT,
            tracking_code TEXT,
            landing_page_url TEXT,
            product_name_override TEXT,
            cta_override TEXT,
            notes TEXT,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, brand_profile_id, product_id)
          );
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS brand_products_brand_idx
            ON brand_products (tenant_id, brand_profile_id, is_active);
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS brand_products_product_idx
            ON brand_products (tenant_id, product_id);
        `);

        // 2. campaign_product_bindings
        await client.query(`
          CREATE TABLE IF NOT EXISTS campaign_product_bindings (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            source_type TEXT NOT NULL,
            source_campaign_id TEXT NOT NULL,
            source_item_id TEXT,
            brand_profile_id TEXT,
            brand_product_id TEXT,
            product_id TEXT NOT NULL,
            product_name_snapshot TEXT,
            product_url_snapshot TEXT,
            affiliate_link_snapshot TEXT,
            tracking_code_snapshot TEXT,
            affiliate_source TEXT NOT NULL,
            affiliate_status TEXT NOT NULL,
            resolved_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await client.query(`
          CREATE UNIQUE INDEX IF NOT EXISTS campaign_product_bindings_source_uq
            ON campaign_product_bindings (
              tenant_id,
              source_type,
              source_campaign_id,
              COALESCE(source_item_id, '')
            );
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS campaign_product_bindings_product_idx
            ON campaign_product_bindings (tenant_id, product_id, brand_profile_id);
        `);

        // 3. content_flow_items columns
        await client.query(`
          ALTER TABLE content_flow_items
            ADD COLUMN IF NOT EXISTS brand_profile_id TEXT,
            ADD COLUMN IF NOT EXISTS brand_product_id TEXT,
            ADD COLUMN IF NOT EXISTS product_id TEXT,
            ADD COLUMN IF NOT EXISTS affiliate_source TEXT,
            ADD COLUMN IF NOT EXISTS affiliate_status TEXT,
            ADD COLUMN IF NOT EXISTS affiliate_resolved_at TIMESTAMPTZ;
        `);

        console.log('[PostgreSQL] Brand–Product Affiliate Routing migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Brand–Product Affiliate Routing migration:', err.message);
      } finally {
        if (client) { try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {} client.release(); }
      }
    };
    migrateBrandProductAffiliateRouting();

    const migrateAffiliateStudioCampaignProgram = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_affiliate_studio_campaign_program_v1'));`);

        await client.query(`
          CREATE TABLE IF NOT EXISTS affiliate_programs (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            brand_profile_id TEXT NOT NULL,
            name TEXT NOT NULL,
            description TEXT,
            objective TEXT,
            target_audience TEXT,
            funnel_mix JSONB,
            start_date TIMESTAMPTZ,
            end_date TIMESTAMPTZ,
            platforms TEXT[],
            kpis TEXT,
            production_target INTEGER,
            status TEXT NOT NULL DEFAULT 'active',
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            created_by TEXT,
            updated_by TEXT
          );
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS affiliate_programs_tenant_brand_idx
            ON affiliate_programs (tenant_id, brand_profile_id);
        `);

        await client.query(`
          CREATE TABLE IF NOT EXISTS affiliate_program_products (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            affiliate_program_id TEXT NOT NULL REFERENCES affiliate_programs(id) ON DELETE CASCADE,
            product_id TEXT NOT NULL,
            brand_product_id TEXT,
            product_snapshot JSONB NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS affiliate_program_products_program_idx
            ON affiliate_program_products (tenant_id, affiliate_program_id);
        `);

        await client.query(`
          CREATE TABLE IF NOT EXISTS affiliate_program_events (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            affiliate_program_id TEXT NOT NULL,
            event_type TEXT NOT NULL,
            actor_id TEXT,
            payload JSONB,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS affiliate_program_events_program_idx
            ON affiliate_program_events (tenant_id, affiliate_program_id);
        `);

        console.log('[PostgreSQL] Affiliate Studio Campaign Program migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Affiliate Studio Campaign Program migration:', err.message);
      } finally {
        if (client) { try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {} client.release(); }
      }
    };
    migrateAffiliateStudioCampaignProgram();

    const migrateAffiliateStudioContentPlannerConnection = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_affiliate_studio_content_planner_connection_v1'));`);

        await client.query(`
          CREATE TABLE IF NOT EXISTS affiliate_program_planners (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            affiliate_program_id TEXT NOT NULL REFERENCES affiliate_programs(id) ON DELETE CASCADE,
            content_planner_id TEXT NOT NULL REFERENCES content_planners(id) ON DELETE CASCADE,
            metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, affiliate_program_id, content_planner_id)
          );
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_aff_prog_planners_lookup
            ON affiliate_program_planners (tenant_id, affiliate_program_id);
        `);

        await client.query(`
          CREATE TABLE IF NOT EXISTS affiliate_planner_row_links (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            affiliate_program_id TEXT NOT NULL REFERENCES affiliate_programs(id) ON DELETE CASCADE,
            content_planner_id TEXT NOT NULL REFERENCES content_planners(id) ON DELETE CASCADE,
            planner_row_id TEXT NOT NULL REFERENCES content_planner_rows(id) ON DELETE CASCADE,
            program_product_id TEXT REFERENCES affiliate_program_products(id) ON DELETE SET NULL,
            funnel_stage TEXT CHECK (funnel_stage IN ('TOFU', 'MOFU', 'BOFU')),
            metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, affiliate_program_id, content_planner_id, planner_row_id)
          );
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_aff_planner_row_links_lookup
            ON affiliate_planner_row_links (tenant_id, affiliate_program_id, content_planner_id);
        `);

        console.log('[PostgreSQL] Affiliate Studio Content Planner Connection migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Affiliate Studio Content Planner Connection migration:', err.message);
      } finally {
        if (client) { try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {} client.release(); }
      }
    };
    migrateAffiliateStudioContentPlannerConnection();

    const migrateAffiliateStudioProductionVisibility = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_affiliate_studio_production_visibility_v1'));`);

        await client.query(`
          CREATE TABLE IF NOT EXISTS affiliate_content_runs (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            brand_profile_id TEXT NOT NULL,
            affiliate_program_id TEXT NOT NULL REFERENCES affiliate_programs(id) ON DELETE CASCADE,
            content_planner_id TEXT NOT NULL REFERENCES content_planners(id) ON DELETE CASCADE,
            planner_row_id TEXT NOT NULL REFERENCES content_planner_rows(id) ON DELETE CASCADE,
            engine_type TEXT NOT NULL CHECK (engine_type IN ('re', 'pillar', 'recipe', 'multiplier', 'instant', 'bridge')),
            engine_campaign_id TEXT,
            engine_item_id TEXT,
            normalized_status TEXT NOT NULL CHECK (normalized_status IN ('Planned', 'Queued', 'Generating', 'Awaiting Review', 'Producing', 'Rendering', 'Ready', 'Scheduled', 'Published', 'Measured')),
            brand_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            product_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            offer_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_aff_runs_lookup
            ON affiliate_content_runs (tenant_id, brand_profile_id, affiliate_program_id);
        `);

        await client.query(`
          CREATE TABLE IF NOT EXISTS affiliate_content_run_events (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            affiliate_content_run_id TEXT NOT NULL REFERENCES affiliate_content_runs(id) ON DELETE CASCADE,
            event_type TEXT NOT NULL,
            actor_id TEXT,
            payload JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_aff_run_events_lookup
            ON affiliate_content_run_events (tenant_id, affiliate_content_run_id);
        `);

        console.log('[PostgreSQL] Affiliate Studio Production Visibility migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Affiliate Studio Production Visibility migration:', err.message);
      } finally {
        if (client) { try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {} client.release(); }
      }
    };
    migrateAffiliateStudioProductionVisibility();

    const migrateAffiliateStudioCreativeIntelligence = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_affiliate_studio_creative_intelligence_v1'));`);

        await client.query(`
          ALTER TABLE affiliate_programs ADD COLUMN IF NOT EXISTS target_demographic TEXT;
        `);
        await client.query(`
          ALTER TABLE affiliate_programs ADD COLUMN IF NOT EXISTS ai_directive TEXT;
        `);
        await client.query(`
          ALTER TABLE affiliate_programs ADD COLUMN IF NOT EXISTS mandatory_outro_line TEXT;
        `);

        console.log('[PostgreSQL] Affiliate Studio Creative Intelligence migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Affiliate Studio Creative Intelligence migration:', err.message);
      } finally {
        if (client) { try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {} client.release(); }
      }
    };
    migrateAffiliateStudioCreativeIntelligence();

    const migrateAffiliateStudioPerformanceFoundation = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_affiliate_studio_performance_foundation_v1'));`);

        await client.query(`
          CREATE TABLE IF NOT EXISTS affiliate_performance_snapshots (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            brand_profile_id TEXT NOT NULL,
            affiliate_program_id TEXT NOT NULL REFERENCES affiliate_programs(id) ON DELETE CASCADE,
            affiliate_content_run_id TEXT REFERENCES affiliate_content_runs(id) ON DELETE SET NULL,
            platform TEXT NOT NULL,
            external_post_id TEXT,
            views_count BIGINT DEFAULT 0,
            likes_count BIGINT DEFAULT 0,
            shares_count BIGINT DEFAULT 0,
            clicks_count BIGINT DEFAULT 0,
            conversions_count BIGINT DEFAULT 0,
            revenue_amount NUMERIC(15,2) DEFAULT 0.00,
            currency TEXT NOT NULL DEFAULT 'IDR',
            status TEXT NOT NULL CHECK (status IN ('measured', 'partial', 'stale', 'unavailable')),
            snapshot_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_aff_perf_snapshots_lookup
            ON affiliate_performance_snapshots (tenant_id, brand_profile_id, affiliate_program_id);
        `);

        console.log('[PostgreSQL] Affiliate Studio Performance Foundation migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Affiliate Studio Performance Foundation migration:', err.message);
      } finally {
        if (client) { try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {} client.release(); }
      }
    };
    migrateAffiliateStudioPerformanceFoundation();

    const migrateAffiliateStudioWorkflowV2Lineage = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_affiliate_studio_workflow_v2_lineage_v1'));`);

        await client.query(`
          CREATE TABLE IF NOT EXISTS affiliate_content_lineage (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            brand_profile_id TEXT NOT NULL,
            affiliate_program_id TEXT,
            content_schedule_id TEXT,
            content_planner_id TEXT,
            planner_row_id TEXT,
            affiliate_content_run_id TEXT,
            publishing_queue_id TEXT,
            external_post_id TEXT,
            lifecycle_stage TEXT NOT NULL DEFAULT 'calendar'
              CHECK (lifecycle_stage IN ('calendar', 'planner', 'approved', 'production', 'ready', 'publishing', 'published', 'measured', 'archived')),
            metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_aff_lineage_lookup
            ON affiliate_content_lineage (tenant_id, brand_profile_id, lifecycle_stage);
          CREATE INDEX IF NOT EXISTS idx_aff_lineage_schedule
            ON affiliate_content_lineage (tenant_id, content_schedule_id);
          CREATE INDEX IF NOT EXISTS idx_aff_lineage_planner_row
            ON affiliate_content_lineage (tenant_id, planner_row_id);
          CREATE INDEX IF NOT EXISTS idx_aff_lineage_run
            ON affiliate_content_lineage (tenant_id, affiliate_content_run_id);
        `);

        await client.query(`
          CREATE TABLE IF NOT EXISTS affiliate_production_scene_projection (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            brand_profile_id TEXT NOT NULL,
            affiliate_content_run_id TEXT NOT NULL,
            scene_index INTEGER NOT NULL,
            duration_sec NUMERIC(5,2) DEFAULT 3.0,
            storyboard_text TEXT,
            visual_prompt TEXT,
            voiceover_script TEXT,
            t2i_engine TEXT,
            t2i_prompt TEXT,
            i2v_engine TEXT,
            i2v_motion_prompt TEXT,
            audio_asset_url TEXT,
            image_asset_url TEXT,
            video_asset_url TEXT,
            scene_status TEXT NOT NULL DEFAULT 'pending'
              CHECK (scene_status IN ('pending', 'generating', 'rendered', 'error')),
            metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, affiliate_content_run_id, scene_index)
          );
        `);
        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_aff_scene_proj_run
            ON affiliate_production_scene_projection (tenant_id, affiliate_content_run_id, scene_index);
        `);

        console.log('[PostgreSQL] Affiliate Studio Workflow V2 Lineage migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Affiliate Studio Workflow V2 Lineage migration:', err.message);
      } finally {
        if (client) { try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {} client.release(); }
      }
    };
    migrateAffiliateStudioWorkflowV2Lineage();

    const migratePublishingScheduler = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_publishing_scheduler_v1'));`);

        await client.query(`
          CREATE TABLE IF NOT EXISTS publishing_accounts (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            platform TEXT NOT NULL CHECK (platform IN ('facebook','instagram')),
            display_name TEXT NOT NULL,
            facebook_page_id TEXT,
            instagram_user_id TEXT,
            linked_facebook_page_id TEXT,
            token_ciphertext TEXT NOT NULL,
            token_expires_at TIMESTAMPTZ,
            permissions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
            timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
            status TEXT NOT NULL DEFAULT 'active',
            paused_at TIMESTAMPTZ,
            last_verified_at TIMESTAMPTZ,
            last_error_code TEXT,
            last_error_message TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, platform, facebook_page_id, instagram_user_id)
          );

          CREATE TABLE IF NOT EXISTS publishing_jobs (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            content_id TEXT NOT NULL,
            account_id TEXT NOT NULL REFERENCES publishing_accounts(id) ON DELETE CASCADE,
            platform TEXT NOT NULL CHECK (platform IN ('facebook','instagram')),
            publish_mode TEXT NOT NULL CHECK (publish_mode IN ('draft','live')),
            media_type TEXT NOT NULL,
            title_snapshot TEXT,
            caption_snapshot TEXT NOT NULL,
            media_url_snapshot TEXT NOT NULL,
            scheduled_at TIMESTAMPTZ NOT NULL,
            status TEXT NOT NULL DEFAULT 'scheduled',
            approval_status TEXT NOT NULL DEFAULT 'not_required',
            approved_by TEXT,
            approved_at TIMESTAMPTZ,
            attempt_count INTEGER NOT NULL DEFAULT 0,
            max_attempts INTEGER NOT NULL DEFAULT 3,
            next_attempt_at TIMESTAMPTZ,
            locked_at TIMESTAMPTZ,
            locked_by TEXT,
            external_container_id TEXT,
            external_post_id TEXT,
            external_permalink TEXT,
            external_media_status TEXT,
            external_object_type TEXT,
            provider_stage TEXT,
            provider_state_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            verified_at TIMESTAMPTZ,
            last_error_code TEXT,
            last_error_message TEXT,
            idempotency_key TEXT NOT NULL,
            published_at TIMESTAMPTZ,
            cancelled_at TIMESTAMPTZ,
            created_by TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, idempotency_key)
          );

          CREATE TABLE IF NOT EXISTS publishing_attempts (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            job_id TEXT NOT NULL REFERENCES publishing_jobs(id) ON DELETE CASCADE,
            attempt_number INTEGER NOT NULL,
            correlation_id TEXT NOT NULL,
            stage TEXT NOT NULL,
            outcome TEXT NOT NULL,
            http_status INTEGER,
            provider_error_code TEXT,
            sanitized_message TEXT,
            external_container_id TEXT,
            external_post_id TEXT,
            started_at TIMESTAMPTZ NOT NULL,
            finished_at TIMESTAMPTZ,
            UNIQUE (job_id, attempt_number, stage)
          );

          CREATE TABLE IF NOT EXISTS publishing_control (
            tenant_id TEXT PRIMARY KEY,
            is_paused BOOLEAN NOT NULL DEFAULT FALSE,
            paused_at TIMESTAMPTZ,
            paused_by TEXT,
            pause_reason TEXT,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );

          CREATE INDEX IF NOT EXISTS publishing_jobs_due_idx
            ON publishing_jobs(status, scheduled_at, next_attempt_at);
          CREATE INDEX IF NOT EXISTS publishing_jobs_tenant_content_idx
            ON publishing_jobs(tenant_id, content_id, created_at DESC);
          CREATE INDEX IF NOT EXISTS publishing_jobs_account_idx
            ON publishing_jobs(tenant_id, account_id, scheduled_at DESC);
          CREATE INDEX IF NOT EXISTS publishing_attempts_job_idx
            ON publishing_attempts(job_id, attempt_number);

          ALTER TABLE publishing_jobs
            ADD COLUMN IF NOT EXISTS external_media_status TEXT,
            ADD COLUMN IF NOT EXISTS external_object_type TEXT,
            ADD COLUMN IF NOT EXISTS provider_stage TEXT,
            ADD COLUMN IF NOT EXISTS provider_state_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

          -- Repliz fields
          ALTER TABLE publishing_accounts ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'meta';
          ALTER TABLE publishing_accounts ADD COLUMN IF NOT EXISTS provider_account_id TEXT;
          ALTER TABLE publishing_accounts ALTER COLUMN token_ciphertext DROP NOT NULL;

          ALTER TABLE publishing_jobs ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'meta';
          ALTER TABLE publishing_jobs ADD COLUMN IF NOT EXISTS external_schedule_id TEXT;
          ALTER TABLE publishing_jobs ADD COLUMN IF NOT EXISTS is_ai_generated BOOLEAN DEFAULT FALSE;
          ALTER TABLE publishing_jobs ADD COLUMN IF NOT EXISTS title_snapshot TEXT;

          -- Drop old platform check constraints dynamically
          DO $$
          DECLARE const_name TEXT;
          BEGIN
            FOR const_name IN
              SELECT conname FROM pg_constraint
              WHERE conrelid = 'publishing_accounts'::regclass AND contype = 'c' 
                AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = 'publishing_accounts'::regclass AND attname = 'platform')]
            LOOP
              EXECUTE format('ALTER TABLE publishing_accounts DROP CONSTRAINT %I', const_name);
            END LOOP;

            FOR const_name IN
              SELECT conname FROM pg_constraint
              WHERE conrelid = 'publishing_jobs'::regclass AND contype = 'c' 
                AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = 'publishing_jobs'::regclass AND attname = 'platform')]
            LOOP
              EXECUTE format('ALTER TABLE publishing_jobs DROP CONSTRAINT %I', const_name);
            END LOOP;
          END $$;

          -- Add new check constraints
          ALTER TABLE publishing_accounts ADD CONSTRAINT publishing_accounts_platform_check 
            CHECK (platform IN ('facebook', 'instagram', 'threads', 'tiktok', 'linkedin', 'youtube'));
          ALTER TABLE publishing_jobs ADD CONSTRAINT publishing_jobs_platform_check 
            CHECK (platform IN ('facebook', 'instagram', 'threads', 'tiktok', 'linkedin', 'youtube'));

          -- Add provider constraints
          DO $$
          BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'publishing_accounts'::regclass AND conname = 'publishing_accounts_provider_check') THEN
              ALTER TABLE publishing_accounts ADD CONSTRAINT publishing_accounts_provider_check CHECK (provider IN ('meta', 'repliz'));
            END IF;
            IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'publishing_jobs'::regclass AND conname = 'publishing_jobs_provider_check') THEN
              ALTER TABLE publishing_jobs ADD CONSTRAINT publishing_jobs_provider_check CHECK (provider IN ('meta', 'repliz'));
            END IF;
          END $$;

          CREATE UNIQUE INDEX IF NOT EXISTS publishing_accounts_repliz_uq 
            ON publishing_accounts (tenant_id, provider, provider_account_id) WHERE (provider = 'repliz');

          CREATE TABLE IF NOT EXISTS publishing_media_staging (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            job_id TEXT NOT NULL REFERENCES publishing_jobs(id) ON DELETE CASCADE,
            provider TEXT NOT NULL CHECK (provider IN ('google_drive', 'cloudflare_r2')),
            external_file_id TEXT NOT NULL,
            public_url TEXT NOT NULL,
            status TEXT NOT NULL,
            verified_at TIMESTAMPTZ,
            expires_at TIMESTAMPTZ NOT NULL,
            deleted_at TIMESTAMPTZ,
            last_error TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, job_id, provider)
          );

          CREATE INDEX IF NOT EXISTS publishing_media_staging_expires_idx
            ON publishing_media_staging (expires_at) WHERE deleted_at IS NULL;

          CREATE TABLE IF NOT EXISTS auto_pipeline_schedules (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            pipeline_type TEXT NOT NULL DEFAULT 'recipe_campaign',
            name TEXT NOT NULL,
            brand_id TEXT NOT NULL,
            preset_key TEXT NOT NULL,
            target_item_id TEXT,
            target_item_title TEXT,
            topic_strategy TEXT NOT NULL DEFAULT 'dynamic_ai',
            topic TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'makanan_utama',
            recipe_count INTEGER NOT NULL DEFAULT 1,
            generation_time TEXT NOT NULL DEFAULT '05:00',
            publish_time TEXT NOT NULL DEFAULT '09:00',
            days_of_week_json JSONB NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
            timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
            repliz_account_ids_json JSONB NOT NULL DEFAULT '[]',
            pipeline_config_json JSONB NOT NULL DEFAULT '{}',
            auto_publish_enabled BOOLEAN NOT NULL DEFAULT TRUE,
            status TEXT NOT NULL DEFAULT 'active',
            schedule_mode TEXT NOT NULL DEFAULT 'recurring',
            target_date DATE,
            publish_date DATE,
            publish_day_offset INTEGER NOT NULL DEFAULT 0,
            last_run_target_date DATE,
            last_run_at TIMESTAMP WITH TIME ZONE,
            last_campaign_id TEXT,
            last_publish_at TIMESTAMP WITH TIME ZONE,
            last_error TEXT,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
          );

          ALTER TABLE auto_pipeline_schedules ADD COLUMN IF NOT EXISTS pipeline_type TEXT NOT NULL DEFAULT 'recipe_campaign';
          ALTER TABLE auto_pipeline_schedules ADD COLUMN IF NOT EXISTS target_item_id TEXT;
          ALTER TABLE auto_pipeline_schedules ADD COLUMN IF NOT EXISTS target_item_title TEXT;
          ALTER TABLE auto_pipeline_schedules ADD COLUMN IF NOT EXISTS pipeline_config_json JSONB NOT NULL DEFAULT '{}';
          ALTER TABLE auto_pipeline_schedules ADD COLUMN IF NOT EXISTS schedule_mode TEXT NOT NULL DEFAULT 'recurring';
          ALTER TABLE auto_pipeline_schedules ADD COLUMN IF NOT EXISTS target_date DATE;
          ALTER TABLE auto_pipeline_schedules ADD COLUMN IF NOT EXISTS publish_date DATE;
          ALTER TABLE auto_pipeline_schedules ADD COLUMN IF NOT EXISTS publish_day_offset INTEGER NOT NULL DEFAULT 0;
          ALTER TABLE auto_pipeline_schedules ADD COLUMN IF NOT EXISTS last_run_target_date DATE;

          CREATE INDEX IF NOT EXISTS auto_pipeline_schedules_publish_date_idx
            ON auto_pipeline_schedules(tenant_id, publish_date);

          CREATE INDEX IF NOT EXISTS auto_pipeline_schedules_tenant_status_idx 
            ON auto_pipeline_schedules(tenant_id, status);

          CREATE INDEX IF NOT EXISTS auto_pipeline_schedules_brand_idx 
            ON auto_pipeline_schedules(tenant_id, brand_id);

          CREATE INDEX IF NOT EXISTS auto_pipeline_schedules_type_idx 
            ON auto_pipeline_schedules(tenant_id, pipeline_type);

          CREATE INDEX IF NOT EXISTS auto_pipeline_schedules_mode_idx 
            ON auto_pipeline_schedules(tenant_id, schedule_mode, status);

          CREATE TABLE IF NOT EXISTS auto_pipeline_jobs (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            schedule_id TEXT,
            brand_id TEXT,
            pipeline_type TEXT NOT NULL DEFAULT 'recipe_campaign',
            job_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
            status TEXT NOT NULL DEFAULT 'queued',
            attempts INTEGER NOT NULL DEFAULT 0,
            max_attempts INTEGER NOT NULL DEFAULT 3,
            error_message TEXT,
            campaign_id TEXT,
            queued_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
            started_at TIMESTAMP WITH TIME ZONE,
            completed_at TIMESTAMP WITH TIME ZONE,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
          );

          CREATE INDEX IF NOT EXISTS auto_pipeline_jobs_tenant_status_idx 
            ON auto_pipeline_jobs(tenant_id, status, queued_at ASC);

          CREATE INDEX IF NOT EXISTS auto_pipeline_jobs_schedule_idx 
            ON auto_pipeline_jobs(tenant_id, schedule_id);
        `);


        console.log('[PostgreSQL] Publishing Scheduler migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Publishing Scheduler migration:', err.message);
      } finally {
        if (client) { try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {} client.release(); }
      }
    };
    const pubSchedMigrationPromise = migratePublishingScheduler();
    pendingSchemaMigrationsPromise = pendingSchemaMigrationsPromise
      ? Promise.all([pendingSchemaMigrationsPromise, pubSchedMigrationPromise])
      : pubSchedMigrationPromise;

    const migrateContentFlowPublishingColumns = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_cf_publishing_columns_v1'));`);
        await client.query(`
          ALTER TABLE content_flow_items
            ADD COLUMN IF NOT EXISTS tiktok_status TEXT DEFAULT 'Not Published',
            ADD COLUMN IF NOT EXISTS tiktok_publish_date TEXT,
            ADD COLUMN IF NOT EXISTS permalink_tiktok TEXT,
            ADD COLUMN IF NOT EXISTS youtube_status TEXT DEFAULT 'Not Published',
            ADD COLUMN IF NOT EXISTS youtube_publish_date TEXT,
            ADD COLUMN IF NOT EXISTS permalink_youtube TEXT,
            ADD COLUMN IF NOT EXISTS threads_status TEXT DEFAULT 'Not Published',
            ADD COLUMN IF NOT EXISTS threads_publish_date TEXT,
            ADD COLUMN IF NOT EXISTS permalink_threads TEXT,
            ADD COLUMN IF NOT EXISTS linkedin_status TEXT DEFAULT 'Not Published',
            ADD COLUMN IF NOT EXISTS linkedin_publish_date TEXT,
            ADD COLUMN IF NOT EXISTS permalink_linkedin TEXT;
        `);

        // Auto-heal ContentFlow items that have live permalinks or successful publishing_jobs
        await client.query(`
          UPDATE content_flow_items
          SET facebook_status = 'Published'
          WHERE facebook_status = 'Not Published' 
            AND (
              (permalink_facebook IS NOT NULL AND permalink_facebook <> '')
              OR id IN (SELECT content_id FROM publishing_jobs WHERE platform = 'facebook' AND status = 'published')
              OR video_id IN (SELECT content_id FROM publishing_jobs WHERE platform = 'facebook' AND status = 'published')
            );
        `);
        console.log('[PostgreSQL] ContentFlow publishing columns migration completed (tiktok/youtube/threads/linkedin & auto-heal).');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] ContentFlow publishing columns migration:', err.message);
      } finally {
        if (client) { try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {} client.release(); }
      }
    };
    migrateContentFlowPublishingColumns();

    const migrateDeconstructTenantAndLibrary = async () => {
      let migrationClient;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_deconstruct_library_v1'));`);
        const runSafeQuery = async (sql) => {
          try {
            await migrationClient.query(sql);
          } catch (e) {
            console.warn(`[PostgreSQL Auto-Migration Safe Warning] ${e.message}`);
          }
        };

        await runSafeQuery(`ALTER TABLE re_deconstruct_batches ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default_tenant';`);
        await runSafeQuery(`ALTER TABLE re_deconstructed_assets ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default_tenant';`);
        await runSafeQuery(`ALTER TABLE deconstructed_assets ADD COLUMN IF NOT EXISTS page_source TEXT;`);
        await runSafeQuery(`ALTER TABLE re_deconstructed_assets ADD COLUMN IF NOT EXISTS page_source TEXT;`);
        await runSafeQuery(`UPDATE re_deconstructed_assets SET page_source = 'Siasat Sehat' WHERE page_source IS NULL OR page_source = '';`);
        await runSafeQuery(`ALTER TABLE re_deconstructed_assets ADD COLUMN IF NOT EXISTS niche TEXT;`);
        await runSafeQuery(`ALTER TABLE re_deconstructed_assets ADD COLUMN IF NOT EXISTS core_problem TEXT;`);
        await runSafeQuery(`ALTER TABLE re_deconstructed_assets ADD COLUMN IF NOT EXISTS core_solution TEXT;`);
        await runSafeQuery(`ALTER TABLE re_deconstructed_assets ADD COLUMN IF NOT EXISTS target_audience_pain_point TEXT;`);
        await runSafeQuery(`ALTER TABLE re_deconstructed_assets ADD COLUMN IF NOT EXISTS queued_at TIMESTAMPTZ;`);
        await runSafeQuery(`ALTER TABLE re_deconstructed_assets ADD COLUMN IF NOT EXISTS deconstructed_at TIMESTAMPTZ;`);
        await runSafeQuery(`ALTER TABLE re_deconstructed_assets ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;`);
        await runSafeQuery(`ALTER TABLE re_deconstructed_assets ALTER COLUMN created_at TYPE TIMESTAMPTZ USING created_at AT TIME ZONE 'UTC';`);
        await runSafeQuery(`ALTER TABLE re_deconstruct_batches ALTER COLUMN created_at TYPE TIMESTAMPTZ USING created_at AT TIME ZONE 'UTC';`);
        await runSafeQuery(`CREATE INDEX IF NOT EXISTS re_deconstruct_assets_library_idx ON re_deconstructed_assets (tenant_id, status, niche, created_at DESC);`);
        await runSafeQuery(`CREATE INDEX IF NOT EXISTS re_deconstruct_assets_queue_idx ON re_deconstructed_assets (tenant_id, batch_id, status, created_at);`);

        // Create re_niches table to store big niches
        await migrationClient.query(`
          CREATE TABLE IF NOT EXISTS re_niches (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);
        // Seed default niches if empty
        const countNiches = await migrationClient.query(`SELECT COUNT(*)::int as cnt FROM re_niches;`);
        if (countNiches.rows[0].cnt === 0) {
          await migrationClient.query(`
            INSERT INTO re_niches (id, name, description) VALUES
            ('health', 'Health', 'Healthy tips, herbs, home remedies, fitness'),
            ('cooking', 'Cooking', 'Savory food recipe, breakfast ideas, cooking tutorials'),
            ('baking', 'Baking', 'Cakes, pastry, cookies, bread recipes'),
            ('skincare', 'Skincare', 'Beauty routines, product reviews, anti-aging, acne solutions'),
            ('home_care', 'Home Care', 'Cleaning hacks, pest control, DIY organizers, laundry tips'),
            ('fashion', 'Fashion', 'OOTD, style tips, outfit matchings'),
            ('tech_gadgets', 'Tech & Gadgets', 'Phone reviews, smart home tools, tech setups')
          `);
          console.log('[PostgreSQL] Seeded default re_niches successfully.');
        }

        // Fix scheduler_jobs auto-increment sequence for PostgreSQL compatibility
        await migrationClient.query(`CREATE SEQUENCE IF NOT EXISTS scheduler_jobs_id_seq;`);
        await migrationClient.query(`ALTER TABLE scheduler_jobs ALTER COLUMN id SET DEFAULT nextval('scheduler_jobs_id_seq');`);
        await migrationClient.query(`SELECT setval('scheduler_jobs_id_seq', GREATEST(COALESCE((SELECT MAX(id) FROM scheduler_jobs), 0) + 1, 1), false);`);

        console.log('[PostgreSQL] Deconstruct Lab tenant & library migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Deconstruct Lab:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_deconstruct_library_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };
    migrateDeconstructTenantAndLibrary();

    const migrateVisualIdentityFoundation = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_visual_identity_foundation_v1'));`);
        
        // 1. Create visual_identity_presets table
        await client.query(`
          CREATE TABLE IF NOT EXISTS visual_identity_presets (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            preset_key TEXT NOT NULL,
            label TEXT NOT NULL,
            description TEXT,
            config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            status TEXT NOT NULL DEFAULT 'active',
            version INTEGER NOT NULL DEFAULT 1,
            created_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, preset_key)
          );
          CREATE INDEX IF NOT EXISTS idx_vip_tenant_status ON visual_identity_presets (tenant_id, status);
        `);

        // 2. Add columns to campaign tables
        const tables = ['re_campaigns', 'pillar_campaigns'];
        for (const tbl of tables) {
          await client.query(`
            ALTER TABLE ${tbl}
              ADD COLUMN IF NOT EXISTS visual_identity_preset_id TEXT,
              ADD COLUMN IF NOT EXISTS visual_identity_preset_version INTEGER
          `);
        }
        console.log('[PostgreSQL] Visual Identity Foundation migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Visual Identity Foundation:', err.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateVisualIdentityFoundation();

    const migrateMetaphorKitUsage = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_metaphor_kit_usage_v1'));`);
        await client.query(`
          CREATE TABLE IF NOT EXISTS metaphor_kit_usage (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            brand_profile_id TEXT,
            campaign_id TEXT,
            item_id TEXT NOT NULL UNIQUE,
            kit_key TEXT NOT NULL,
            topic_keys TEXT,
            reason TEXT,
            used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_mku_brand_recent ON metaphor_kit_usage (tenant_id, brand_profile_id, used_at DESC);
        `);
        console.log('[PostgreSQL] Metaphor Kit Usage migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Metaphor Kit Usage:', err.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock(hashtext(\'makna_metaphor_kit_usage_v1\'))'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateMetaphorKitUsage();

    const migrateMultiplierTasksTenantAndBatch = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_multiplier_tasks_v1'));`);
        await client.query(`
          CREATE TABLE IF NOT EXISTS re_multiplier_tasks (
            id TEXT PRIMARY KEY,
            deconstruct_asset_id TEXT REFERENCES re_deconstructed_assets(id) ON DELETE CASCADE,
            target_product_url TEXT,
            affiliate_url TEXT,
            vso_config_json TEXT,
            bridging_config_json TEXT,
            audio_config_json TEXT,
            remake_storyboard_json TEXT,
            t2i_i2v_prompts_json TEXT,
            new_caption TEXT,
            glabs_task_ids TEXT,
            ffmpeg_output_path TEXT,
            status TEXT DEFAULT 'pending_resolution',
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
          );
        `);

        // Check if relation is an ordinary table ('r')
        const relCheck = await client.query(`
          SELECT relkind FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = current_schema() AND c.relname = 're_multiplier_tasks';
        `);
        const relkind = relCheck.rows[0]?.relkind;

        if (relkind === 'r') {
          const cols = [
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default_tenant';`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS batch_id TEXT;`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS target_product_id TEXT;`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS row_index INTEGER;`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS product_snapshot_json JSONB;`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS error_message TEXT;`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS t2i_images_json TEXT;`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS paused_previous_status TEXT;`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS generate_recipe INTEGER DEFAULT 0;`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS yt_title TEXT;`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS campaign_name VARCHAR(255);`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS brand_profile_id VARCHAR(100);`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS account_name VARCHAR(100);`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS nextcloud_video_url TEXT;`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS nextcloud_md_url TEXT;`,
            `ALTER TABLE re_multiplier_tasks ADD COLUMN IF NOT EXISTS nextcloud_folder_url TEXT;`,
            `CREATE INDEX IF NOT EXISTS re_multiplier_tasks_brand_idx ON re_multiplier_tasks (tenant_id, brand_profile_id);`,
            `CREATE INDEX IF NOT EXISTS re_multiplier_tasks_tenant_status_created_idx ON re_multiplier_tasks (tenant_id, status, created_at);`,
            `CREATE INDEX IF NOT EXISTS re_multiplier_tasks_batch_lookup_idx ON re_multiplier_tasks (tenant_id, batch_id, row_index);`
          ];
          for (const colSql of cols) {
            try {
              await client.query(colSql);
            } catch (colErr) {
              console.warn('[PostgreSQL Auto-Migration Safe Warning]', colErr.message);
            }
          }
        }
        console.log('[PostgreSQL] Multiplier Tasks tenant & batch migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Multiplier Tasks:', err.message);
      } finally {
        if (client) { try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {} client.release(); }
      }
    };
    migrateMultiplierTasksTenantAndBatch();

    const migrateVisualReferenceAssets = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_visual_reference_assets_v1'));`);
        await client.query(`
          CREATE TABLE IF NOT EXISTS visual_reference_assets (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            owner_type TEXT NOT NULL,
            owner_id TEXT NOT NULL,
            universe_id TEXT,
            asset_role TEXT NOT NULL,
            version INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'draft',
            source_type TEXT NOT NULL,
            storage_path TEXT,
            public_path TEXT,
            mime_type TEXT,
            byte_size BIGINT,
            sha256 TEXT,
            width INTEGER,
            height INTEGER,
            generation_prompt TEXT,
            negative_prompt TEXT,
            provider TEXT,
            provider_task_id TEXT,
            provider_result_url TEXT,
            metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            review_notes TEXT,
            failure_code TEXT,
            failure_message TEXT,
            created_by TEXT,
            approved_by TEXT,
            approved_at TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, owner_type, owner_id, asset_role, version)
          );
          CREATE INDEX IF NOT EXISTS idx_vra_lookup ON visual_reference_assets (tenant_id, owner_type, owner_id, asset_role, status);
          CREATE UNIQUE INDEX IF NOT EXISTS idx_vra_one_approved ON visual_reference_assets (tenant_id, owner_type, owner_id, asset_role) WHERE status = 'approved';
          CREATE INDEX IF NOT EXISTS idx_vra_provider_task ON visual_reference_assets (tenant_id, provider_task_id) WHERE provider_task_id IS NOT NULL;
        `);
        console.log('[PostgreSQL] Visual Reference Assets migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Visual Reference Assets:', err.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateVisualReferenceAssets();

    const migrateYouTubeStudioMvp = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_youtube_studio_mvp_v1'));`);
        
        await client.query(`
          CREATE TABLE IF NOT EXISTS youtube_channels (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            name TEXT NOT NULL,
            channel_handle TEXT,
            status TEXT NOT NULL DEFAULT 'active',
            primary_locale TEXT NOT NULL DEFAULT 'id-ID',
            youtube_account_ref TEXT,
            created_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_ytc_tenant ON youtube_channels (tenant_id, status);

          CREATE TABLE IF NOT EXISTS youtube_channel_strategies (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            channel_id TEXT NOT NULL REFERENCES youtube_channels(id) ON DELETE CASCADE,
            status TEXT NOT NULL DEFAULT 'active',
            config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            universe_id TEXT,
            universe_snapshot_json JSONB,
            visual_identity_preset_id TEXT,
            visual_identity_version INTEGER,
            visual_identity_snapshot_json JSONB,
            created_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_yts_tenant ON youtube_channel_strategies (tenant_id, channel_id, status);

          CREATE TABLE IF NOT EXISTS youtube_series (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            channel_id TEXT NOT NULL REFERENCES youtube_channels(id) ON DELETE CASCADE,
            strategy_id TEXT NOT NULL REFERENCES youtube_channel_strategies(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            pillar TEXT,
            config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            status TEXT NOT NULL DEFAULT 'active',
            created_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_yt_series ON youtube_series (tenant_id, channel_id, status);

          CREATE TABLE IF NOT EXISTS youtube_episodes (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            channel_id TEXT NOT NULL REFERENCES youtube_channels(id) ON DELETE CASCADE,
            series_id TEXT NOT NULL REFERENCES youtube_series(id) ON DELETE CASCADE,
            strategy_id TEXT NOT NULL REFERENCES youtube_channel_strategies(id) ON DELETE CASCADE,
            title TEXT NOT NULL,
            locale TEXT NOT NULL,
            target_duration_seconds INTEGER NOT NULL DEFAULT 600,
            priority INTEGER NOT NULL DEFAULT 0,
            target_publish_at TIMESTAMP,
            status TEXT NOT NULL DEFAULT 'Idea',
            production_snapshot_json JSONB,
            created_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_yt_episodes ON youtube_episodes (tenant_id, channel_id, status);

          CREATE TABLE IF NOT EXISTS youtube_episode_blueprints (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            episode_id TEXT NOT NULL REFERENCES youtube_episodes(id) ON DELETE CASCADE,
            content_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            version INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'draft',
            created_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_yt_blueprints ON youtube_episode_blueprints (tenant_id, episode_id);

          CREATE TABLE IF NOT EXISTS youtube_episode_scripts (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            episode_id TEXT NOT NULL REFERENCES youtube_episodes(id) ON DELETE CASCADE,
            blueprint_id TEXT NOT NULL REFERENCES youtube_episode_blueprints(id) ON DELETE CASCADE,
            locale TEXT NOT NULL,
            script_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            version INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'draft',
            review_note TEXT,
            approved_by TEXT,
            approved_at TIMESTAMP,
            created_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_yt_scripts ON youtube_episode_scripts (tenant_id, episode_id, status);

          CREATE TABLE IF NOT EXISTS youtube_production_packages (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            episode_id TEXT NOT NULL REFERENCES youtube_episodes(id) ON DELETE CASCADE,
            approved_script_id TEXT NOT NULL REFERENCES youtube_episode_scripts(id) ON DELETE CASCADE,
            scene_manifest_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            voice_manifest_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            subtitle_asset_json JSONB,
            status TEXT NOT NULL DEFAULT 'pending',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_yt_prod_packages ON youtube_production_packages (tenant_id, episode_id);

          CREATE TABLE IF NOT EXISTS youtube_render_jobs (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            episode_id TEXT NOT NULL REFERENCES youtube_episodes(id) ON DELETE CASCADE,
            production_package_id TEXT REFERENCES youtube_production_packages(id) ON DELETE CASCADE,
            job_type TEXT NOT NULL DEFAULT 'final',
            idempotency_key TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'queued',
            progress INTEGER NOT NULL DEFAULT 0,
            input_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            output_asset_json JSONB DEFAULT '{}'::jsonb,
            error_code TEXT,
            error_message TEXT,
            cost_json JSONB DEFAULT '{}'::jsonb,
            started_at TIMESTAMP,
            completed_at TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(tenant_id, idempotency_key)
          );
          CREATE INDEX IF NOT EXISTS idx_yt_render_jobs ON youtube_render_jobs (tenant_id, episode_id, status);

          CREATE TABLE IF NOT EXISTS youtube_publishing_packages (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            episode_id TEXT NOT NULL REFERENCES youtube_episodes(id) ON DELETE CASCADE,
            title TEXT,
            description TEXT,
            chapters_json JSONB,
            thumbnail_asset_json JSONB,
            upload_privacy TEXT NOT NULL DEFAULT 'private',
            approval_status TEXT NOT NULL DEFAULT 'draft',
            youtube_video_id TEXT,
            youtube_studio_url TEXT,
            upload_status TEXT NOT NULL DEFAULT 'draft',
            error_message TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_yt_publishing ON youtube_publishing_packages (tenant_id, episode_id);

          CREATE TABLE IF NOT EXISTS youtube_episode_short_derivatives (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            episode_id TEXT NOT NULL REFERENCES youtube_episodes(id) ON DELETE CASCADE,
            start_ms INTEGER NOT NULL,
            end_ms INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'draft',
            short_workflow_ref TEXT,
            metadata_json JSONB,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_yt_derivatives ON youtube_episode_short_derivatives (tenant_id, episode_id);
        `);
        console.log('[PostgreSQL] YouTube Studio MVP migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi YouTube Studio MVP:', err.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateYouTubeStudioMvp();

    const migrateYouTubeStudioEditorial = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_youtube_studio_editorial_v1'));`);
        
        await client.query(`
          -- Add brief_json to youtube_channel_strategies if not exists
          ALTER TABLE youtube_channel_strategies ADD COLUMN IF NOT EXISTS brief_json JSONB DEFAULT '{}'::jsonb;
          
          -- Alter default value of status in youtube_channel_strategies to draft
          ALTER TABLE youtube_channel_strategies ALTER COLUMN status SET DEFAULT 'draft';
          
          -- Create unique index idx_yts_one_active_per_channel to enforce single active strategy per channel
          CREATE UNIQUE INDEX IF NOT EXISTS idx_yts_one_active_per_channel
            ON youtube_channel_strategies (tenant_id, channel_id)
            WHERE status = 'active';

          -- Create table youtube_episode_ideas
          CREATE TABLE IF NOT EXISTS youtube_episode_ideas (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            channel_id TEXT NOT NULL REFERENCES youtube_channels(id) ON DELETE CASCADE,
            series_id TEXT NOT NULL REFERENCES youtube_series(id) ON DELETE CASCADE,
            strategy_id TEXT NOT NULL REFERENCES youtube_channel_strategies(id) ON DELETE CASCADE,
            locale TEXT NOT NULL,
            title TEXT NOT NULL,
            angle TEXT,
            content_promise TEXT,
            rationale TEXT,
            target_duration_seconds INTEGER NOT NULL DEFAULT 600,
            status TEXT NOT NULL DEFAULT 'suggested',
            source TEXT DEFAULT 'ai',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_ytei_tenant_series ON youtube_episode_ideas (tenant_id, series_id, status);

          -- Add source_idea_id to youtube_episodes
          ALTER TABLE youtube_episodes ADD COLUMN IF NOT EXISTS source_idea_id TEXT;
        `);
        console.log('[PostgreSQL] YouTube Studio Editorial migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi YouTube Studio Editorial:', err.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateYouTubeStudioEditorial();

    const migrateYouTubeStudioBlueprintScript = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_youtube_studio_blueprint_script_v1'));`);
        await client.query(`
          -- Create table research briefs
          CREATE TABLE IF NOT EXISTS youtube_episode_research_briefs (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            episode_id TEXT NOT NULL REFERENCES youtube_episodes(id) ON DELETE CASCADE,
            content_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            version INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'draft',
            created_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE UNIQUE INDEX IF NOT EXISTS idx_yterb_tenant_episode_ver 
            ON youtube_episode_research_briefs (tenant_id, episode_id, version);

          -- Alter blueprints table
          ALTER TABLE youtube_episode_blueprints 
            ADD COLUMN IF NOT EXISTS approved_by TEXT,
            ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP,
            ADD COLUMN IF NOT EXISTS context_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb;
          CREATE UNIQUE INDEX IF NOT EXISTS idx_ytebp_tenant_episode_ver 
            ON youtube_episode_blueprints (tenant_id, episode_id, version);

          -- Alter scripts table
          ALTER TABLE youtube_episode_scripts 
            ADD COLUMN IF NOT EXISTS context_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb;
          CREATE UNIQUE INDEX IF NOT EXISTS idx_ytesc_tenant_episode_ver 
            ON youtube_episode_scripts (tenant_id, episode_id, version);
        `);
        console.log('[PostgreSQL] YouTube Studio Blueprint & Script Phase 2 migrations completed.');
      } catch (e) {
        console.warn('[PostgreSQL Auto-Migration Warning] Phase 2 migration failed:', e.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateYouTubeStudioBlueprintScript();

    const migrateYouTubeStudioPhase2_5 = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_youtube_studio_phase_2_5'));`);
        await client.query(`
          ALTER TABLE youtube_episodes
            ADD COLUMN IF NOT EXISTS duration_source TEXT NOT NULL DEFAULT 'channel',
            ADD COLUMN IF NOT EXISTS generation_profile_key TEXT,
            ADD COLUMN IF NOT EXISTS voice_provider TEXT DEFAULT 'google_tts',
            ADD COLUMN IF NOT EXISTS voice_persona TEXT DEFAULT 'Orus';
        `);
        console.log('[PostgreSQL] YouTube Studio Duration & Profiles Phase 2.5 migrations completed.');
      } catch (e) {
        console.warn('[PostgreSQL Auto-Migration Warning] Phase 2.5 migration failed:', e.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateYouTubeStudioPhase2_5();

    const migrateYouTubeStudioPhase3 = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_youtube_studio_phase_3'));`);
        await client.query(`
          -- Alter existing youtube_production_packages table to add new columns if they don't exist
          ALTER TABLE youtube_production_packages ADD COLUMN IF NOT EXISTS plan_json JSONB;
          ALTER TABLE youtube_production_packages ADD COLUMN IF NOT EXISTS generation_profile_key TEXT;
          ALTER TABLE youtube_production_packages ADD COLUMN IF NOT EXISTS context_snapshot_json JSONB;
          ALTER TABLE youtube_production_packages ADD COLUMN IF NOT EXISTS approved_by TEXT;
          ALTER TABLE youtube_production_packages ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP;
          ALTER TABLE youtube_production_packages ADD COLUMN IF NOT EXISTS preview_asset_json JSONB;
          ALTER TABLE youtube_production_packages ADD COLUMN IF NOT EXISTS final_asset_json JSONB;

          -- youtube_production_packages
          CREATE TABLE IF NOT EXISTS youtube_production_packages (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            episode_id TEXT NOT NULL REFERENCES youtube_episodes(id) ON DELETE CASCADE,
            approved_script_id TEXT NOT NULL,
            generation_profile_key TEXT NOT NULL,
            plan_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            context_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            status TEXT NOT NULL DEFAULT 'draft',
            approved_by TEXT,
            approved_at TIMESTAMP,
            preview_asset_json JSONB,
            final_asset_json JSONB,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );

          -- youtube_production_assets
          CREATE TABLE IF NOT EXISTS youtube_production_assets (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            production_package_id TEXT NOT NULL REFERENCES youtube_production_packages(id) ON DELETE CASCADE,
            scene_index INTEGER NOT NULL,
            shot_index INTEGER NOT NULL,
            asset_type TEXT NOT NULL,
            generation_profile_key TEXT,
            generation_duration_seconds INTEGER,
            prompt_snapshot TEXT,
            provider_task_id TEXT,
            source_asset_json JSONB,
            output_asset_json JSONB,
            status TEXT NOT NULL DEFAULT 'queued',
            attempt_count INTEGER NOT NULL DEFAULT 0,
            cost_json JSONB DEFAULT '{}'::jsonb,
            error_code TEXT,
            error_message TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );

          -- youtube_production_jobs
          CREATE TABLE IF NOT EXISTS youtube_production_jobs (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            production_package_id TEXT NOT NULL REFERENCES youtube_production_packages(id) ON DELETE CASCADE,
            asset_id TEXT REFERENCES youtube_production_assets(id) ON DELETE CASCADE,
            job_kind TEXT NOT NULL,
            idempotency_key TEXT UNIQUE NOT NULL,
            status TEXT NOT NULL DEFAULT 'queued',
            progress INTEGER NOT NULL DEFAULT 0,
            payload_snapshot_json JSONB DEFAULT '{}'::jsonb,
            error_code TEXT,
            error_message TEXT,
            started_at TIMESTAMP,
            completed_at TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
        `);
        // Ensure scheduler_jobs has auto-increment sequence (may already exist if Deconstruct Lab ran)
        await client.query(`CREATE SEQUENCE IF NOT EXISTS scheduler_jobs_id_seq;`);
        await client.query(`ALTER TABLE scheduler_jobs ALTER COLUMN id SET DEFAULT nextval('scheduler_jobs_id_seq');`);
        await client.query(`SELECT setval('scheduler_jobs_id_seq', GREATEST(COALESCE((SELECT MAX(id) FROM scheduler_jobs), 0) + 1, 1), false);`);

        console.log('[PostgreSQL] YouTube Studio Production Factory Phase 3 migrations completed.');
      } catch (e) {
        console.warn('[PostgreSQL Auto-Migration Warning] Phase 3 migration failed:', e.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock_all()'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateYouTubeStudioPhase3();

    // ── YouTube Studio KB Foundation (Fase 3.5A) ──
    const migrateYouTubeStudioKbFoundation = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_youtube_studio_kb_v1'));`);
        await client.query(`
          -- youtube_knowledge_bases: one document per (tenant, scope, scope_id, kb_type)
          CREATE TABLE IF NOT EXISTS youtube_knowledge_bases (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            kb_type TEXT NOT NULL,
            scope TEXT NOT NULL CHECK (scope IN ('tenant', 'channel', 'series')),
            scope_id TEXT NOT NULL,
            title TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','active','superseded','archived')),
            created_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_yt_kb_scope ON youtube_knowledge_bases (tenant_id, scope, scope_id, kb_type);
          CREATE INDEX IF NOT EXISTS idx_yt_kb_status ON youtube_knowledge_bases (tenant_id, status);

          -- youtube_knowledge_base_revisions: immutable revision history
          CREATE TABLE IF NOT EXISTS youtube_knowledge_base_revisions (
            id TEXT PRIMARY KEY,
            kb_id TEXT NOT NULL REFERENCES youtube_knowledge_bases(id) ON DELETE CASCADE,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            revision_number INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','active','superseded','archived')),
            content_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            ai_generated BOOLEAN NOT NULL DEFAULT false,
            parent_revision_id TEXT REFERENCES youtube_knowledge_base_revisions(id),
            activated_by TEXT,
            activated_at TIMESTAMP,
            archived_by TEXT,
            archived_at TIMESTAMP,
            created_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_yt_kb_revisions ON youtube_knowledge_base_revisions (kb_id, status);
          CREATE INDEX IF NOT EXISTS idx_yt_kb_active_rev ON youtube_knowledge_base_revisions (tenant_id, kb_id, status) WHERE status = 'active';

          -- youtube_kb_bindings: attach active KB revisions to channel or series
          CREATE TABLE IF NOT EXISTS youtube_kb_bindings (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            scope TEXT NOT NULL CHECK (scope IN ('channel', 'series')),
            scope_id TEXT NOT NULL,
            kb_id TEXT NOT NULL REFERENCES youtube_knowledge_bases(id) ON DELETE CASCADE,
            kb_type TEXT NOT NULL,
            is_override BOOLEAN NOT NULL DEFAULT false,
            created_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, scope, scope_id, kb_type)
          );
          CREATE INDEX IF NOT EXISTS idx_yt_kb_bindings ON youtube_kb_bindings (tenant_id, scope, scope_id);
        `);
        console.log('[PostgreSQL] YouTube Studio KB Foundation migration completed.');
      } catch (e) {
        console.warn('[PostgreSQL Auto-Migration Warning] KB Foundation migration failed:', e.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock(hashtext(\'makna_youtube_studio_kb_v1\'));'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateYouTubeStudioKbFoundation();

    // ── YouTube Studio Hybrid Production (Fase 3.5B) ──
    const migrateYouTubeStudioHybridProduction = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_youtube_studio_hybrid_v1'));`);
        await client.query(`
          -- youtube_production_batches table
          CREATE TABLE IF NOT EXISTS youtube_production_batches (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            production_package_id TEXT NOT NULL REFERENCES youtube_production_packages(id) ON DELETE CASCADE,
            batch_type TEXT NOT NULL CHECK (batch_type IN ('prompt_package', 'start_frame', 'voiceover', 'visual_video')),
            status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'processing', 'reviewing', 'completed', 'failed')),
            created_by TEXT,
            approved_by TEXT,
            approved_at TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_yt_prod_batches ON youtube_production_batches (tenant_id, production_package_id, batch_type);

          -- Add hybrid fields to youtube_production_assets
          ALTER TABLE youtube_production_assets ADD COLUMN IF NOT EXISTS generation_mode TEXT;
          ALTER TABLE youtube_production_assets ADD COLUMN IF NOT EXISTS t2i_prompt TEXT;
          ALTER TABLE youtube_production_assets ADD COLUMN IF NOT EXISTS i2v_prompt TEXT;
          ALTER TABLE youtube_production_assets ADD COLUMN IF NOT EXISTS t2v_prompt TEXT;
          ALTER TABLE youtube_production_assets ADD COLUMN IF NOT EXISTS negative_prompt TEXT;
          ALTER TABLE youtube_production_assets ADD COLUMN IF NOT EXISTS continuity_tokens TEXT;
          ALTER TABLE youtube_production_assets ADD COLUMN IF NOT EXISTS batch_id TEXT REFERENCES youtube_production_batches(id) ON DELETE SET NULL;
        `);
        console.log('[PostgreSQL] YouTube Studio Hybrid Production migration completed.');
      } catch (e) {
        console.warn('[PostgreSQL Auto-Migration Warning] Hybrid Production migration failed:', e.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock(hashtext(\'makna_youtube_studio_hybrid_v1\'));'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateYouTubeStudioHybridProduction();

    // ── YouTube Studio Voice Speed (Fase 3.5C) ──
    const migrateYouTubeStudioVoiceSpeed = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_youtube_studio_voice_speed_v1'));`);
        await client.query(`
          ALTER TABLE youtube_episodes ADD COLUMN IF NOT EXISTS voice_speed REAL DEFAULT 1.0;
        `);
        console.log('[PostgreSQL] YouTube Studio Voice Speed migration completed.');
      } catch (e) {
        console.warn('[PostgreSQL Auto-Migration Warning] Voice Speed migration failed:', e.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock(hashtext(\'makna_youtube_studio_voice_speed_v1\'));'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateYouTubeStudioVoiceSpeed();

    // ── YouTube Studio Narration & Duration Sync (Fase 3.5D) ──
    const migrateYouTubeNarrationDurationSync = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_youtube_narration_duration_sync_v1'));`);
        await client.query(`
          ALTER TABLE youtube_episodes ADD COLUMN IF NOT EXISTS narration_profile_key TEXT DEFAULT 'general_id';
          ALTER TABLE youtube_production_packages ADD COLUMN IF NOT EXISTS duration_analysis_json JSONB;
        `);
        console.log('[PostgreSQL] YouTube Studio Narration & Duration Sync migration completed.');
      } catch (e) {
        console.warn('[PostgreSQL Auto-Migration Warning] Narration & Duration Sync migration failed:', e.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock(hashtext(\'makna_youtube_narration_duration_sync_v1\'));'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateYouTubeNarrationDurationSync();

    // ── YouTube Studio Multi-Speaker Narrative (Stage A) ──
    const migrateYouTubeMultiSpeakerNarrative = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_youtube_multi_speaker_narrative_v1'));`);
        await client.query(`
          ALTER TABLE youtube_episodes
            ADD COLUMN IF NOT EXISTS narrative_config_json JSONB NOT NULL DEFAULT '{}'::jsonb;

          ALTER TABLE youtube_production_assets
            ADD COLUMN IF NOT EXISTS audio_block_id TEXT,
            ADD COLUMN IF NOT EXISTS speaker_id TEXT;
        `);
        console.log('[PostgreSQL] YouTube Studio Multi-Speaker Narrative migration completed.');
      } catch (e) {
        console.warn('[PostgreSQL Auto-Migration Warning] Multi-Speaker Narrative migration failed:', e.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock(hashtext(\'makna_youtube_multi_speaker_narrative_v1\'));'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateYouTubeMultiSpeakerNarrative();

    const migrateYouTubeChannelCharacterVoiceRegistry = async () => {
      let client;
      try {
        client = await pool.connect();
        await client.query(`SELECT pg_advisory_lock(hashtext('makna_youtube_channel_character_voice_registry_v1'));`);
        await client.query(`
          CREATE TABLE IF NOT EXISTS youtube_channel_audio_configs (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            channel_id TEXT NOT NULL REFERENCES youtube_channels(id) ON DELETE CASCADE,
            locale TEXT NOT NULL,
            audio_production_mode TEXT NOT NULL CHECK (audio_production_mode IN ('standalone_tts', 'native_scene_audio')),
            audio_experience TEXT NOT NULL DEFAULT 'narrative_dialogue' CHECK (audio_experience IN ('narrative_dialogue', 'spoken_asmr', 'no_talking_asmr', 'mixed_asmr')),
            provider TEXT NOT NULL CHECK (provider IN ('minimax', 'google_tts', 'glabs_google_flow')),
            model_key TEXT,
            synthesis_strategy TEXT NOT NULL DEFAULT 'segmented_turns',
            native_voice_capability TEXT CHECK (native_voice_capability IN ('voice_reference', 'descriptive_prompt', 'unavailable')),
            sonic_identity_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'superseded')),
            version INTEGER NOT NULL DEFAULT 1,
            created_by TEXT,
            activated_by TEXT,
            activated_at TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, channel_id, locale, version)
          );
          
          CREATE UNIQUE INDEX IF NOT EXISTS idx_yt_channel_audio_configs_active
            ON youtube_channel_audio_configs (tenant_id, channel_id, locale)
            WHERE status = 'active';

          CREATE TABLE IF NOT EXISTS youtube_channel_speakers (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            channel_id TEXT NOT NULL REFERENCES youtube_channels(id) ON DELETE CASCADE,
            speaker_id TEXT NOT NULL,
            display_name TEXT NOT NULL,
            speaker_type TEXT NOT NULL CHECK (speaker_type IN ('narrator', 'character')),
            universe_character_id TEXT,
            description TEXT,
            voice_identity_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired')),
            created_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, channel_id, speaker_id)
          );

          CREATE TABLE IF NOT EXISTS youtube_speaker_voice_castings (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            channel_speaker_id TEXT NOT NULL REFERENCES youtube_channel_speakers(id) ON DELETE RESTRICT,
            locale TEXT NOT NULL,
            binding_kind TEXT NOT NULL CHECK (binding_kind IN ('tts', 'flow_native')),
            provider TEXT NOT NULL CHECK (provider IN ('minimax', 'google_tts', 'glabs_google_flow')),
            persona_key TEXT,
            voice_reference_id TEXT,
            descriptive_voice_prompt TEXT,
            speed REAL NOT NULL DEFAULT 1.0,
            delivery_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            pronunciation_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired')),
            version INTEGER NOT NULL DEFAULT 1,
            created_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, channel_speaker_id, locale, binding_kind, provider, version)
          );

          CREATE TABLE IF NOT EXISTS youtube_series_cast_bindings (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            series_id TEXT NOT NULL REFERENCES youtube_series(id) ON DELETE CASCADE,
            channel_speaker_id TEXT NOT NULL REFERENCES youtube_channel_speakers(id) ON DELETE RESTRICT,
            recurring_role TEXT,
            relationship_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            status TEXT NOT NULL DEFAULT 'active',
            UNIQUE (tenant_id, series_id, channel_speaker_id)
          );

          CREATE TABLE IF NOT EXISTS youtube_episode_cast_bindings (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            episode_id TEXT NOT NULL REFERENCES youtube_episodes(id) ON DELETE CASCADE,
            channel_speaker_id TEXT NOT NULL REFERENCES youtube_channel_speakers(id) ON DELETE RESTRICT,
            episode_role TEXT,
            objective TEXT,
            UNIQUE (tenant_id, episode_id, channel_speaker_id)
          );
        `);
        console.log('[PostgreSQL] YouTube Channel Audio & Speaker Registry migration completed.');
      } catch (e) {
        console.warn('[PostgreSQL Auto-Migration Warning] Channel Audio Registry migration failed:', e.message);
      } finally {
        if (client) {
          try { await client.query('SELECT pg_advisory_unlock(hashtext(\'makna_youtube_channel_character_voice_registry_v1\'));'); } catch(_) {}
          client.release();
        }
      }
    };
    migrateYouTubeChannelCharacterVoiceRegistry();

    const migrateHermesAgentOrchestration = async () => {
      let migrationClient;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_hermes_agent_orchestration_v1'));`);
        await migrationClient.query(`
          CREATE TABLE IF NOT EXISTS agent_automation_runs (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            schedule_id TEXT,
            run_id TEXT,
            status TEXT NOT NULL DEFAULT 'scheduled',
            idempotency_key TEXT NOT NULL,
            hermes_run_id TEXT,
            research_task_id TEXT,
            research_callback_key TEXT,
            research_policy_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            operator_job_id TEXT,
            publishing_policy_json JSONB NOT NULL DEFAULT '{"mode":"draft_only"}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            completed_at TIMESTAMPTZ
          );
          ALTER TABLE agent_automation_runs
            ADD COLUMN IF NOT EXISTS research_callback_key TEXT,
            ADD COLUMN IF NOT EXISTS last_error_code TEXT,
            ADD COLUMN IF NOT EXISTS last_error_message TEXT;
          CREATE UNIQUE INDEX IF NOT EXISTS agent_automation_runs_tenant_idempotency_uq
            ON agent_automation_runs(tenant_id, idempotency_key);
          CREATE INDEX IF NOT EXISTS agent_automation_runs_status_idx
            ON agent_automation_runs(tenant_id, status);

          CREATE TABLE IF NOT EXISTS agent_research_revisions (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            run_id TEXT NOT NULL REFERENCES agent_automation_runs(id) ON DELETE CASCADE,
            revision INTEGER NOT NULL DEFAULT 1,
            payload_json JSONB NOT NULL,
            payload_sha256 TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(run_id, revision)
          );

          CREATE TABLE IF NOT EXISTS agent_publishing_intents (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            run_id TEXT NOT NULL REFERENCES agent_automation_runs(id) ON DELETE CASCADE,
            content_flow_item_id TEXT NOT NULL,
            account_id TEXT NOT NULL,
            platform TEXT NOT NULL,
            publishing_policy_json JSONB NOT NULL DEFAULT '{"mode":"draft_only"}'::jsonb,
            status TEXT NOT NULL DEFAULT 'pending',
            approved_at TIMESTAMPTZ,
            approved_by TEXT,
            payload_sha256 TEXT NOT NULL,
            idempotency_key TEXT NOT NULL,
            scheduled_at TIMESTAMPTZ,
            publishing_job_id TEXT,
            approval_idempotency_key TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(tenant_id, content_flow_item_id, account_id, payload_sha256)
          );
          ALTER TABLE agent_publishing_intents
            ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS publishing_job_id TEXT,
            ADD COLUMN IF NOT EXISTS approval_idempotency_key TEXT;

          CREATE TABLE IF NOT EXISTS agent_automation_events (
            id BIGSERIAL PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            run_id TEXT NOT NULL REFERENCES agent_automation_runs(id) ON DELETE CASCADE,
            event_type TEXT NOT NULL,
            event_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS agent_automation_events_run_idx
            ON agent_automation_events(tenant_id, run_id, created_at DESC);
        `);
        console.log('[PostgreSQL] Hermes Agent Orchestration migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Hermes Agent Orchestration:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_hermes_agent_orchestration_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };
    migrateHermesAgentOrchestration();

    const migrateAffiliateContentSchedules = async () => {
      let migrationClient = null;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_affiliate_content_schedules_v1'));`);
        await migrationClient.query(`
          CREATE TABLE IF NOT EXISTS affiliate_content_schedules (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            plan_type TEXT NOT NULL CHECK (plan_type IN ('brand_editorial', 'product_campaign')),
            brand_name TEXT NOT NULL,
            product_id TEXT,
            product_name TEXT,
            cep_code TEXT,
            pillar_name TEXT,
            promotion_context TEXT,
            target_platforms JSONB NOT NULL DEFAULT '["instagram","tiktok"]'::jsonb,
            target_account_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
            scheduled_at TIMESTAMPTZ NOT NULL,
            status TEXT NOT NULL DEFAULT 'planned' 
              CHECK (status IN ('planned', 'in_production', 'ready_to_schedule', 'scheduled', 'published', 'cancelled')),
            content_flow_id TEXT,
            publishing_job_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
            created_by TEXT,
            brand_profile_id TEXT,
            affiliate_program_id TEXT,
            content_planner_id TEXT,
            dispatch_status TEXT DEFAULT 'draft',
            dispatched_at TIMESTAMPTZ,
            dispatch_idempotency_key TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );

          ALTER TABLE affiliate_content_schedules
            ADD COLUMN IF NOT EXISTS brand_profile_id TEXT,
            ADD COLUMN IF NOT EXISTS affiliate_program_id TEXT,
            ADD COLUMN IF NOT EXISTS content_planner_id TEXT,
            ADD COLUMN IF NOT EXISTS dispatch_status TEXT DEFAULT 'draft',
            ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS dispatch_idempotency_key TEXT;

          CREATE INDEX IF NOT EXISTS idx_affiliate_schedules_date 
            ON affiliate_content_schedules(tenant_id, brand_name, scheduled_at);

          CREATE INDEX IF NOT EXISTS idx_affiliate_schedules_brand_profile
            ON affiliate_content_schedules(tenant_id, brand_profile_id);

          CREATE INDEX IF NOT EXISTS idx_affiliate_schedules_status
            ON affiliate_content_schedules(tenant_id, status);
        `);
        console.log('[PostgreSQL] Affiliate Content Schedules migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Affiliate Content Schedules:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_affiliate_content_schedules_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };
    migrateAffiliateContentSchedules();

    const migrateThreadsAffiliateRadar = async () => {
      let migrationClient;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_threads_affiliate_radar_v1'));`);

        await migrationClient.query(`
          CREATE TABLE IF NOT EXISTS threads_monitoring_keywords (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            keyword TEXT NOT NULL,
            category TEXT DEFAULT 'general',
            is_active BOOLEAN DEFAULT TRUE,
            check_interval_minutes INT DEFAULT 30,
            last_checked_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT uq_threads_tenant_keyword UNIQUE (tenant_id, keyword)
          );

          CREATE TABLE IF NOT EXISTS threads_discovered_posts (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            keyword_id UUID REFERENCES threads_monitoring_keywords(id) ON DELETE SET NULL,
            thread_id TEXT NOT NULL,
            post_url TEXT NOT NULL,
            author_username TEXT,
            author_name TEXT,
            author_avatar_url TEXT,
            post_content TEXT NOT NULL,
            reply_count INT DEFAULT 0,
            post_published_at TIMESTAMPTZ,
            status TEXT DEFAULT 'pending_analysis',
            skip_reason TEXT,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT uq_threads_tenant_post UNIQUE (tenant_id, thread_id)
          );

          CREATE TABLE IF NOT EXISTS threads_reply_drafts (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            discovered_post_id UUID NOT NULL REFERENCES threads_discovered_posts(id) ON DELETE CASCADE,
            matched_product_id TEXT,
            reply_text TEXT NOT NULL,
            reply_strategy TEXT DEFAULT 'soft_in_bio',
            product_image_url TEXT,
            shopee_affiliate_url TEXT,
            ai_confidence_score INT DEFAULT 80,
            ai_intent_category TEXT,
            status TEXT DEFAULT 'draft',
            reviewed_by TEXT,
            reviewed_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
          );

          CREATE TABLE IF NOT EXISTS threads_execution_logs (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            reply_draft_id UUID NOT NULL REFERENCES threads_reply_drafts(id) ON DELETE CASCADE,
            repliz_account_id TEXT,
            repliz_comment_id TEXT,
            delay_applied_seconds INT,
            status TEXT NOT NULL,
            error_message TEXT,
            executed_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
          );

          CREATE TABLE IF NOT EXISTS threads_radar_schedules (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            name TEXT DEFAULT 'Default Radar Schedule',
            is_active BOOLEAN DEFAULT TRUE,
            schedule_mode TEXT DEFAULT 'specific',
            active_days TEXT[] DEFAULT ARRAY['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'],
            specific_hours TEXT[] DEFAULT ARRAY['08:00','12:30','17:00','20:30'],
            interval_hours INT DEFAULT 3,
            range_start TEXT DEFAULT '07:00',
            range_end TEXT DEFAULT '22:00',
            selected_account_id TEXT,
            selected_account_username TEXT,
            last_run_at TIMESTAMPTZ,
            next_run_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT uq_threads_tenant_schedule UNIQUE (tenant_id, name)
          );

          ALTER TABLE threads_radar_schedules 
            ADD COLUMN IF NOT EXISTS selected_account_id TEXT,
            ADD COLUMN IF NOT EXISTS selected_account_username TEXT;

          CREATE TABLE IF NOT EXISTS threads_connected_accounts (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            account_id TEXT NOT NULL,
            username TEXT,
            name TEXT,
            avatar_url TEXT,
            status TEXT DEFAULT 'active',
            is_selected BOOLEAN DEFAULT FALSE,
            raw_data JSONB,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT uq_threads_tenant_acc UNIQUE (tenant_id, account_id)
          );

          CREATE TABLE IF NOT EXISTS threads_series_posts (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            schedule_id TEXT,
            account_id TEXT NOT NULL,
            account_username TEXT,
            post_objective TEXT NOT NULL DEFAULT 'personal_product',
            format TEXT NOT NULL DEFAULT 'series',
            visual_mode TEXT NOT NULL DEFAULT 'glabs',
            visual_prompt_t2i TEXT,
            image_url TEXT,
            series_data JSONB NOT NULL DEFAULT '[]'::jsonb,
            cta_target TEXT,
            status TEXT NOT NULL DEFAULT 'draft',
            repliz_schedule_id TEXT,
            scheduled_at TIMESTAMPTZ,
            published_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
          );

          ALTER TABLE threads_series_posts ALTER COLUMN account_id DROP NOT NULL;
          ALTER TABLE threads_series_posts ADD COLUMN IF NOT EXISTS theme TEXT;
          ALTER TABLE threads_series_posts ADD COLUMN IF NOT EXISTS series_count INTEGER DEFAULT 5;
          ALTER TABLE threads_series_posts ADD COLUMN IF NOT EXISTS part_1_text TEXT;
          ALTER TABLE threads_series_posts ADD COLUMN IF NOT EXISTS part_2_text TEXT;
          ALTER TABLE threads_series_posts ADD COLUMN IF NOT EXISTS part_3_text TEXT;
          ALTER TABLE threads_series_posts ADD COLUMN IF NOT EXISTS part_4_text TEXT;
          ALTER TABLE threads_series_posts ADD COLUMN IF NOT EXISTS part_5_text TEXT;
          ALTER TABLE threads_series_posts ADD COLUMN IF NOT EXISTS media_url TEXT;
          ALTER TABLE threads_series_posts ADD COLUMN IF NOT EXISTS glabs_task_id TEXT;
          ALTER TABLE threads_series_posts ADD COLUMN IF NOT EXISTS error_log TEXT;
          ALTER TABLE threads_series_posts ADD COLUMN IF NOT EXISTS meta JSONB DEFAULT '{}'::jsonb;

          CREATE INDEX IF NOT EXISTS idx_threads_series_tenant_status 
            ON threads_series_posts(tenant_id, status, created_at DESC);

          CREATE INDEX IF NOT EXISTS idx_threads_discovered_status 
            ON threads_discovered_posts(tenant_id, status, created_at DESC);

          CREATE INDEX IF NOT EXISTS idx_threads_drafts_status 
            ON threads_reply_drafts(tenant_id, status, created_at DESC);
        `);
        console.log('[PostgreSQL] Threads Affiliate Radar tables migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Threads Affiliate Radar:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_threads_affiliate_radar_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };
    migrateThreadsAffiliateRadar();

    const migrateContentPerformanceAnalytics = async () => {
      let migrationClient;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_content_performance_analytics_v1'));`);

        await migrationClient.query(`
          CREATE TABLE IF NOT EXISTS account_metric_daily (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            publishing_account_id TEXT NOT NULL REFERENCES publishing_accounts(id) ON DELETE CASCADE,
            provider_account_id TEXT,
            platform TEXT NOT NULL,
            metric_date DATE NOT NULL,
            source TEXT NOT NULL DEFAULT 'repliz',
            views BIGINT,
            reach BIGINT,
            engagement BIGINT,
            video_views BIGINT,
            profile_views BIGINT,
            new_follows BIGINT,
            unfollows BIGINT,
            followers_total BIGINT,
            raw_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            captured_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, publishing_account_id, metric_date)
          );

          CREATE TABLE IF NOT EXISTS post_metric_snapshots (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            publishing_job_id TEXT REFERENCES publishing_jobs(id) ON DELETE SET NULL,
            publishing_account_id TEXT NOT NULL REFERENCES publishing_accounts(id) ON DELETE CASCADE,
            platform TEXT NOT NULL,
            external_post_id TEXT NOT NULL,
            permalink TEXT,
            post_created_at TIMESTAMPTZ,
            snapshot_tag TEXT NOT NULL CHECK (snapshot_tag IN ('h24', 'h72', 'd7', 'latest')),
            source TEXT NOT NULL DEFAULT 'repliz',
            age_hours NUMERIC,
            views BIGINT,
            reach BIGINT,
            clicks BIGINT,
            reactions BIGINT,
            likes BIGINT,
            comments BIGINT,
            shares BIGINT,
            saves BIGINT,
            avg_watch_sec NUMERIC,
            total_watch_sec NUMERIC,
            view_pct NUMERIC,
            full_watch_rate NUMERIC,
            skip_rate NUMERIC,
            insight_available BOOLEAN NOT NULL DEFAULT TRUE,
            raw_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            captured_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, publishing_account_id, external_post_id, snapshot_tag)
          );

          ALTER TABLE publishing_accounts
            ADD COLUMN IF NOT EXISTS insights_status TEXT NOT NULL DEFAULT 'unknown',
            ADD COLUMN IF NOT EXISTS insights_checked_at TIMESTAMPTZ;

          CREATE INDEX IF NOT EXISTS post_metric_job_idx ON post_metric_snapshots (tenant_id, publishing_job_id);
          CREATE INDEX IF NOT EXISTS post_metric_acct_idx ON post_metric_snapshots (tenant_id, publishing_account_id, post_created_at DESC);
          CREATE INDEX IF NOT EXISTS acct_metric_date_idx ON account_metric_daily (tenant_id, metric_date DESC);
        `);

        console.log('[PostgreSQL] Content Performance Analytics migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Content Performance Analytics:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_content_performance_analytics_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };

    const migrateResearchV2Bridge = async () => {
      let migrationClient;
      try {
        const { RESEARCH_V2_MIGRATION_SQL } = await import('./schema/migrate-research-v2.mjs');
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_research_v2_bridge'));`);
        await migrationClient.query(RESEARCH_V2_MIGRATION_SQL);
        console.log('[PostgreSQL] Research v2 Bridge tables migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gagal migrasi Research v2 Bridge:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_research_v2_bridge'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };

    const migrateTtsStudioElevenLabsMultiTenant = async () => {
      let migrationClient;
      try {
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_tts_studio_elevenlabs_v1'));`);
        await migrationClient.query(`
          CREATE TABLE IF NOT EXISTS tts_studio_batches (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            source_type TEXT NOT NULL,
            source_ref_id TEXT,
            provider_active TEXT NOT NULL,
            voice_persona TEXT NOT NULL,
            config_speed REAL DEFAULT 1.0,
            config_volume REAL DEFAULT 1.0,
            tts_model_quality TEXT DEFAULT 'speech-2.8-turbo',
            language TEXT DEFAULT 'id-ID',
            elevenlabs_stability DOUBLE PRECISION,
            elevenlabs_similarity_boost DOUBLE PRECISION,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
          );
          ALTER TABLE tts_studio_batches
            ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            ADD COLUMN IF NOT EXISTS language TEXT DEFAULT 'id-ID',
            ADD COLUMN IF NOT EXISTS elevenlabs_stability DOUBLE PRECISION,
            ADD COLUMN IF NOT EXISTS elevenlabs_similarity_boost DOUBLE PRECISION;
          CREATE INDEX IF NOT EXISTS idx_tts_studio_batches_tenant_created
            ON tts_studio_batches (tenant_id, created_at DESC);
          CREATE TABLE IF NOT EXISTS tts_studio_clips (
            id TEXT PRIMARY KEY,
            batch_id TEXT NOT NULL REFERENCES tts_studio_batches(id) ON DELETE CASCADE,
            clip_index INTEGER NOT NULL,
            source_text TEXT NOT NULL,
            audio_path TEXT,
            status TEXT DEFAULT 'pending',
            word_timings_json TEXT,
            word_timings_source TEXT,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
          );
        `);
        console.log('[PostgreSQL] TTS Studio ElevenLabs & tenant isolation migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] TTS Studio ElevenLabs/Tenant:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_tts_studio_elevenlabs_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };

    const migrateGlabsModelAlignment = async () => {
      let migrationClient;
      try {
        const { migrateGlabsModels } = await import('./schema/migrate-glabs-models.mjs');
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_glabs_model_alignment_v1'));`);
        const summary = await migrateGlabsModels(migrationClient, { dryRun: false });
        console.log('[PostgreSQL] G-Labs model alignment migration completed:', JSON.stringify(summary));
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] G-Labs model alignment:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_glabs_model_alignment_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };

    const migrateCarouselEngineFoundation = async () => {
      let migrationClient;
      try {
        const { PT_GIM_CAROUSEL_IDENTITY_SEEDS, LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS } = await import('./carousel-defaults.js');
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_carousel_engine_v1'));`);
        await migrationClient.query(`
          CREATE TABLE IF NOT EXISTS carousel_identities (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            brand_id TEXT NOT NULL,
            identity_key TEXT NOT NULL,
            label TEXT NOT NULL,
            logo_url TEXT,
            default_layout_key TEXT NOT NULL DEFAULT 'architectural_editorial_v1',
            config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            status TEXT NOT NULL DEFAULT 'active',
            version INTEGER NOT NULL DEFAULT 1,
            created_by TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tenant_id, identity_key)
          );
          CREATE INDEX IF NOT EXISTS idx_carousel_identities_tenant_brand_status
            ON carousel_identities (tenant_id, brand_id, status);

          CREATE TABLE IF NOT EXISTS carousel_projects (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            brand_id TEXT NOT NULL,
            carousel_identity_id TEXT REFERENCES carousel_identities(id) ON DELETE SET NULL,
            layout_template_key TEXT NOT NULL,
            title TEXT NOT NULL,
            slides_json JSONB NOT NULL DEFAULT '[]'::jsonb,
            captions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            media_urls_json JSONB NOT NULL DEFAULT '[]'::jsonb,
            contact_sheet_url TEXT,
            content_flow_id TEXT,
            render_status TEXT NOT NULL DEFAULT 'rendered',
            approval_status TEXT NOT NULL DEFAULT 'pending_approval',
            approved_by TEXT,
            approved_at TIMESTAMPTZ,
            rejection_reason TEXT,
            created_by TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_carousel_projects_tenant_status
            ON carousel_projects (tenant_id, approval_status, created_at DESC);
          CREATE INDEX IF NOT EXISTS idx_carousel_projects_tenant_brand
            ON carousel_projects (tenant_id, brand_id, created_at DESC);

          ALTER TABLE publishing_jobs
            ADD COLUMN IF NOT EXISTS media_urls_json JSONB NOT NULL DEFAULT '[]'::jsonb,
            ADD COLUMN IF NOT EXISTS media_alts_json JSONB NOT NULL DEFAULT '[]'::jsonb;
        `);

        for (const seed of [...PT_GIM_CAROUSEL_IDENTITY_SEEDS, ...LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS]) {
          await migrationClient.query(`
            INSERT INTO carousel_identities (
              id, tenant_id, brand_id, identity_key, label, logo_url,
              default_layout_key, config_json, status, version, created_by
            ) VALUES (
              $1, $2, $3, $4, $5, $6,
              $7, $8::jsonb, 'active', 1, 'system_seed'
            )
            ON CONFLICT (tenant_id, identity_key) DO NOTHING
          `, [
            seed.id,
            seed.tenant_id,
            seed.brand_id,
            seed.identity_key,
            seed.label,
            seed.logo_url,
            seed.default_layout_key,
            JSON.stringify(seed.config_json)
          ]);
        }
        console.log('[PostgreSQL] Carousel Engine foundation & PT GIM identity seed migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Carousel Engine foundation:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_carousel_engine_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };

    const migrateGelombang2StaticAndCatalog = async () => {
      let migrationClient;
      try {
        await carouselEngineMigrationPromise.catch(() => {});
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_gelombang2_static_catalog_v1'));`);
        await migrationClient.query(`
          ALTER TABLE product_extractions
            ADD COLUMN IF NOT EXISTS product_type TEXT NOT NULL DEFAULT 'physical_affiliate',
            ADD COLUMN IF NOT EXISTS product_meta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            ADD COLUMN IF NOT EXISTS asset_kit_json JSONB NOT NULL DEFAULT '{}'::jsonb;

          CREATE INDEX IF NOT EXISTS idx_product_extractions_tenant_product_type
            ON product_extractions (tenant_id, product_type);

          CREATE TABLE IF NOT EXISTS static_projects (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            brand_id TEXT NOT NULL,
            product_id TEXT REFERENCES product_extractions(id) ON DELETE SET NULL,
            carousel_identity_id TEXT REFERENCES carousel_identities(id) ON DELETE SET NULL,
            layout_template_key TEXT NOT NULL,
            aspect_ratio TEXT NOT NULL DEFAULT '4:5',
            angle_tag TEXT,
            purpose TEXT NOT NULL DEFAULT 'paid_ad',
            title TEXT NOT NULL,
            payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            caption TEXT,
            media_url TEXT,
            content_flow_id TEXT,
            render_status TEXT NOT NULL DEFAULT 'rendered',
            approval_status TEXT NOT NULL DEFAULT 'pending_approval',
            approved_by TEXT,
            approved_at TIMESTAMPTZ,
            rejection_reason TEXT,
            created_by TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_static_projects_tenant_status
            ON static_projects (tenant_id, approval_status, created_at DESC);
          CREATE INDEX IF NOT EXISTS idx_static_projects_tenant_brand
            ON static_projects (tenant_id, brand_id, created_at DESC);
          CREATE INDEX IF NOT EXISTS idx_static_projects_tenant_product
            ON static_projects (tenant_id, product_id);

          CREATE TABLE IF NOT EXISTS ad_creative_packs (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            brand_id TEXT NOT NULL,
            product_id TEXT REFERENCES product_extractions(id) ON DELETE SET NULL,
            pack_name TEXT NOT NULL,
            angle_tag TEXT,
            items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
            drive_manifest_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            status TEXT NOT NULL DEFAULT 'exported',
            created_by TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_ad_creative_packs_tenant_brand
            ON ad_creative_packs (tenant_id, brand_id, created_at DESC);
          CREATE INDEX IF NOT EXISTS idx_ad_creative_packs_tenant_product
            ON ad_creative_packs (tenant_id, product_id);
        `);
        console.log('[PostgreSQL] Gelombang 2 Multi-Type Catalog, Static Projects & Ad Packs migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gelombang 2 Static & Catalog:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_gelombang2_static_catalog_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };

    const migrateGelombang3RemotionEngine = async () => {
      let migrationClient;
      try {
        await carouselEngineMigrationPromise.catch(() => {});
        await gelombang2MigrationPromise.catch(() => {});
        migrationClient = await pool.connect();
        await migrationClient.query(`SELECT pg_advisory_lock(hashtext('makna_gelombang3_remotion_v1'));`);
        await migrationClient.query(`
          CREATE TABLE IF NOT EXISTS remotion_projects (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL DEFAULT 'default_tenant',
            brand_id TEXT NOT NULL,
            product_id TEXT REFERENCES product_extractions(id) ON DELETE SET NULL,
            carousel_identity_id TEXT REFERENCES carousel_identities(id) ON DELETE SET NULL,
            composition_key TEXT NOT NULL,
            aspect_ratios_json JSONB NOT NULL DEFAULT '["9:16","4:5"]'::jsonb,
            angle_tag TEXT,
            purpose TEXT NOT NULL DEFAULT 'paid_ad',
            title TEXT NOT NULL,
            storyboard_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            vo_mode TEXT NOT NULL DEFAULT 'draft',
            vo_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            output_urls_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            contact_sheet_url TEXT,
            content_flow_ids_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            render_status TEXT NOT NULL DEFAULT 'queued',
            render_progress_pct INTEGER NOT NULL DEFAULT 0,
            render_error TEXT,
            locked_at TIMESTAMPTZ,
            locked_by TEXT,
            approval_status TEXT NOT NULL DEFAULT 'pending_approval',
            approved_by TEXT,
            approved_at TIMESTAMPTZ,
            rejection_reason TEXT,
            created_by TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          CREATE INDEX IF NOT EXISTS idx_remotion_projects_fifo_queue
            ON remotion_projects (render_status, created_at ASC);
          CREATE INDEX IF NOT EXISTS idx_remotion_projects_tenant_status
            ON remotion_projects (tenant_id, approval_status, created_at DESC);
          CREATE INDEX IF NOT EXISTS idx_remotion_projects_tenant_brand
            ON remotion_projects (tenant_id, brand_id, created_at DESC);
        `);
        console.log('[PostgreSQL] Gelombang 3 Remotion Modular v2 table migration completed.');
      } catch (err) {
        console.warn('[PostgreSQL Auto-Migration Warning] Gelombang 3 Remotion Engine:', err.message);
      } finally {
        if (migrationClient) {
          await migrationClient.query(`SELECT pg_advisory_unlock(hashtext('makna_gelombang3_remotion_v1'));`).catch(() => {});
          migrationClient.release();
        }
      }
    };

    const contentPerfMigrationPromise = migrateContentPerformanceAnalytics();
    const researchV2MigrationPromise = migrateResearchV2Bridge();
    const ttsStudioMigrationPromise = migrateTtsStudioElevenLabsMultiTenant();
    const glabsModelAlignmentPromise = migrateGlabsModelAlignment();
    const carouselEngineMigrationPromise = migrateCarouselEngineFoundation();
    const gelombang2MigrationPromise = migrateGelombang2StaticAndCatalog();
    const gelombang3MigrationPromise = migrateGelombang3RemotionEngine();
    pendingSchemaMigrationsPromise = pendingSchemaMigrationsPromise
      ? Promise.all([pendingSchemaMigrationsPromise, contentPerfMigrationPromise, researchV2MigrationPromise, ttsStudioMigrationPromise, glabsModelAlignmentPromise, carouselEngineMigrationPromise, gelombang2MigrationPromise, gelombang3MigrationPromise])
      : Promise.all([contentPerfMigrationPromise, researchV2MigrationPromise, ttsStudioMigrationPromise, glabsModelAlignmentPromise, carouselEngineMigrationPromise, gelombang2MigrationPromise, gelombang3MigrationPromise]);
    }
  }
  return pool;
}

export async function pgQuery(text, params = []) {
  const pool = getPgPool();
  if (pendingSchemaMigrationsPromise && !/pg_class|information_schema|ADD COLUMN IF NOT EXISTS audio_engine_mode/i.test(text || '')) {
    const p = pendingSchemaMigrationsPromise;
    try {
      await p.catch(() => {});
    } finally {
      if (pendingSchemaMigrationsPromise === p) {
        pendingSchemaMigrationsPromise = null;
      }
    }
  }
  const executor = pgTransactionContext.getStore() || pool;
  const start = Date.now();
  try {
    const res = await executor.query(text, params);
    const duration = Date.now() - start;
    if (duration > 1000) {
      console.warn(`[PostgreSQL Slow Query] ${duration}ms: ${text.slice(0, 80)}`);
    }
    return res;
  } catch (err) {
    console.error('[PostgreSQL Query Error]', err.message, 'SQL:', text);
    throw err;
  }
}

export async function withPgTransaction(callback) {
  const inherited = pgTransactionContext.getStore();
  if (inherited) return callback(inherited);
  const client = await getPgPool().connect();
  try {
    await client.query('BEGIN');
    const result = await pgTransactionContext.run(client, () => callback(client));
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function closePgPool() {
  if (!pool) return;
  const activePool = pool;
  pool = null;
  await activePool.end();
}
