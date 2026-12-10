const VIDEO_MODEL_MIGRATION_MAP = {
  omni_flash: 'omni_flash_12',
  veo_31_fast: 'veo_31_lite',
  veo_31_quality: 'veo_31_lite',
  veo_31_fast_relaxed: 'veo_31_lite_relaxed'
};

export function mapRetiredVideoModel(value) {
  const clean = typeof value === 'string' ? value.trim() : '';
  return VIDEO_MODEL_MIGRATION_MAP[clean] || value;
}

function normalizePresetConfigObject(cfg) {
  if (!cfg || typeof cfg !== 'object') return { changed: false, next: cfg };
  let changed = false;
  const next = { ...cfg };
  if (typeof next.video_model === 'string') {
    const mapped = mapRetiredVideoModel(next.video_model);
    if (mapped !== next.video_model) {
      next.video_model = mapped;
      changed = true;
    }
  }
  if (next.visual_engine && typeof next.visual_engine === 'object' && typeof next.visual_engine.video_model === 'string') {
    const mapped = mapRetiredVideoModel(next.visual_engine.video_model);
    if (mapped !== next.visual_engine.video_model) {
      next.visual_engine = { ...next.visual_engine, video_model: mapped };
      changed = true;
    }
  }
  return { changed, next };
}

async function hasColumn(client, tableName, columnName) {
  const res = await client.query(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = $1 AND column_name = $2
     LIMIT 1`,
    [tableName, columnName]
  );
  return res.rowCount > 0;
}

/**
 * Idempotently migrate retiring/retired G-Labs image & video models in the active schema.
 * Safe to run multiple times and safe under --dry-run.
 */
export async function migrateGlabsModels(client, { dryRun = false } = {}) {
  const summary = {
    webhook_image_model_updated: 0,
    webhook_video_model_updated: 0,
    operator_presets_rows_updated: 0,
    pillar_campaigns_updated: 0,
    re_campaigns_updated: 0,
    auto_pipeline_schedules_updated: 0,
    re_multiplier_tasks_updated: 0
  };

  if (await hasColumn(client, 'tenant_settings', 'setting_key')) {
    if (dryRun) {
      const r1 = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM tenant_settings
         WHERE setting_key = 'webhook_image_model' AND setting_value = 'nano_banana_pro'`
      );
      summary.webhook_image_model_updated = r1.rows[0]?.cnt || 0;
      const r2 = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM tenant_settings
         WHERE setting_key = 'webhook_video_model'
           AND setting_value IN ('omni_flash', 'veo_31_fast', 'veo_31_quality', 'veo_31_fast_relaxed')`
      );
      summary.webhook_video_model_updated = r2.rows[0]?.cnt || 0;
    } else {
      const u1 = await client.query(
        `UPDATE tenant_settings SET setting_value = 'nano_banana_2'
         WHERE setting_key = 'webhook_image_model' AND setting_value = 'nano_banana_pro'`
      );
      summary.webhook_image_model_updated = u1.rowCount || 0;

      const u2 = await client.query(
        `UPDATE tenant_settings
         SET setting_value = CASE setting_value
           WHEN 'omni_flash' THEN 'omni_flash_12'
           WHEN 'veo_31_fast' THEN 'veo_31_lite'
           WHEN 'veo_31_quality' THEN 'veo_31_lite'
           WHEN 'veo_31_fast_relaxed' THEN 'veo_31_lite_relaxed'
           ELSE setting_value
         END
         WHERE setting_key = 'webhook_video_model'
           AND setting_value IN ('omni_flash', 'veo_31_fast', 'veo_31_quality', 'veo_31_fast_relaxed')`
      );
      summary.webhook_video_model_updated = u2.rowCount || 0;
    }

    const presetsRes = await client.query(
      `SELECT tenant_id, setting_value FROM tenant_settings WHERE setting_key = 'operator_presets_json'`
    );
    for (const row of presetsRes.rows) {
      let parsed;
      try {
        parsed = typeof row.setting_value === 'string' ? JSON.parse(row.setting_value) : row.setting_value;
      } catch {
        continue;
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
      let rowChanged = false;
      const nextMap = { ...parsed };
      for (const [k, v] of Object.entries(nextMap)) {
        const { changed, next } = normalizePresetConfigObject(v);
        if (changed) {
          nextMap[k] = next;
          rowChanged = true;
        }
      }
      if (rowChanged) {
        summary.operator_presets_rows_updated++;
        if (!dryRun) {
          await client.query(
            `UPDATE tenant_settings SET setting_value = $1
             WHERE tenant_id = $2 AND setting_key = 'operator_presets_json'`,
            [JSON.stringify(nextMap), row.tenant_id]
          );
        }
      }
    }
  }

  for (const [tableName, counterKey] of [
    ['pillar_campaigns', 'pillar_campaigns_updated'],
    ['re_campaigns', 're_campaigns_updated']
  ]) {
    if (await hasColumn(client, tableName, 'video_model')) {
      if (dryRun) {
        const r = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM ${tableName}
           WHERE video_model IN ('omni_flash', 'veo_31_fast', 'veo_31_quality', 'veo_31_fast_relaxed')`
        );
        summary[counterKey] = r.rows[0]?.cnt || 0;
      } else {
        const u = await client.query(
          `UPDATE ${tableName}
           SET video_model = CASE video_model
             WHEN 'omni_flash' THEN 'omni_flash_12'
             WHEN 'veo_31_fast' THEN 'veo_31_lite'
             WHEN 'veo_31_quality' THEN 'veo_31_lite'
             WHEN 'veo_31_fast_relaxed' THEN 'veo_31_lite_relaxed'
             ELSE video_model
           END
           WHERE video_model IN ('omni_flash', 'veo_31_fast', 'veo_31_quality', 'veo_31_fast_relaxed')`
        );
        summary[counterKey] = u.rowCount || 0;
      }
    }
  }

  if (await hasColumn(client, 'auto_pipeline_schedules', 'pipeline_config_json')) {
    const schedRes = await client.query(`SELECT id, pipeline_config_json FROM auto_pipeline_schedules`);
    for (const row of schedRes.rows) {
      let parsed;
      try {
        parsed = typeof row.pipeline_config_json === 'string'
          ? JSON.parse(row.pipeline_config_json)
          : row.pipeline_config_json;
      } catch {
        continue;
      }
      const { changed, next } = normalizePresetConfigObject(parsed);
      if (changed) {
        summary.auto_pipeline_schedules_updated++;
        if (!dryRun) {
          await client.query(
            `UPDATE auto_pipeline_schedules SET pipeline_config_json = $1::jsonb WHERE id = $2`,
            [JSON.stringify(next), row.id]
          );
        }
      }
    }
  }

  if (await hasColumn(client, 're_multiplier_tasks', 'vso_config_json')) {
    const mulRes = await client.query(
      `SELECT id, vso_config_json FROM re_multiplier_tasks
       WHERE vso_config_json LIKE '%omni_flash%'
          OR vso_config_json LIKE '%veo_31_fast%'
          OR vso_config_json LIKE '%veo_31_quality%'`
    );
    for (const row of mulRes.rows) {
      let parsed;
      try {
        parsed = typeof row.vso_config_json === 'string'
          ? JSON.parse(row.vso_config_json)
          : row.vso_config_json;
      } catch {
        continue;
      }
      if (!parsed || typeof parsed !== 'object') continue;
      let changed = false;
      const next = { ...parsed };
      for (const k of ['video_model', 'videoModel']) {
        if (typeof next[k] === 'string') {
          const mapped = mapRetiredVideoModel(next[k]);
          if (mapped !== next[k]) {
            next[k] = mapped;
            changed = true;
          }
        }
      }
      if (changed) {
        summary.re_multiplier_tasks_updated++;
        if (!dryRun) {
          await client.query(
            `UPDATE re_multiplier_tasks SET vso_config_json = $1 WHERE id = $2`,
            [JSON.stringify(next), row.id]
          );
        }
      }
    }
  }

  return summary;
}
