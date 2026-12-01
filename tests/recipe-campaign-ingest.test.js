import test from 'node:test';
import assert from 'node:assert/strict';
import { ingestRecipePlannerToPillarCampaign } from '../lib/recipe-campaign-ingest.js';
import { getDb } from '../lib/db.js';
import { closePgPool } from '../lib/db-pg.js';
import { stopCampaignScheduler } from '../lib/campaign-scheduler.js';

test.after(async () => {
  stopCampaignScheduler();
  await new Promise(resolve => setTimeout(resolve, 800));
  await closePgPool();
  process.exit(0);
});

test('ingestRecipePlannerToPillarCampaign rejects missing planner ID', async () => {
  await assert.rejects(async () => {
    await ingestRecipePlannerToPillarCampaign({ plannerId: null });
  }, /planner_id wajib diisi/);
});

test('ingestRecipePlannerToPillarCampaign module is correctly defined and exportable', () => {
  assert.equal(typeof ingestRecipePlannerToPillarCampaign, 'function');
});

test('ingestRecipePlannerToPillarCampaign successfully ingests recipe planner rows to OPC bundle', async () => {
  const db = getDb();
  const testPlannerId = `test_pln_${Date.now()}`;
  const testTenantId = 'default_tenant';

  // 1. Insert test planner
  await db.prepare(`
    INSERT INTO content_planners (
      id, title, account_name, planner_focus, recipe_config_json, products_snapshot_json, status, target_audience, tenant_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    testPlannerId,
    'Test Recipe Campaign Ingest',
    'culinary_test_account',
    'recipe_campaign',
    JSON.stringify({ category: 'minuman', product_ids: ['prod_test_1', 'prod_test_2'] }),
    JSON.stringify([
      { product_id: 'prod_test_1', name: 'Organic Cocoa Powder' },
      { product_id: 'prod_test_2', name: 'High Speed Blender' }
    ]),
    'planned',
    'genz_casual',
    testTenantId
  );

  // 2. Insert test planner rows
  const row1Id = `cpr_test_${Date.now()}_1`;
  const row2Id = `cpr_test_${Date.now()}_2`;

  const idea1 = {
    title: 'Iced Dark Chocolate Mocha',
    category: 'minuman',
    hook: 'Minuman cokelat kafe terenak!',
    primary_product_id: 'prod_test_1',
    primary_product_name: 'Organic Cocoa Powder',
    visual_highlight: 'Thick cocoa drizzle'
  };

  const idea2 = {
    title: 'Avocado Smoothie Extra Silky',
    category: 'minuman',
    hook: 'Smoothie selembut sutra dalam 3 menit!',
    primary_product_id: 'prod_test_2',
    primary_product_name: 'High Speed Blender',
    visual_highlight: 'Swirling smoothie in glass'
  };

  await db.prepare(`
    INSERT INTO content_planner_rows (
      id, planner_id, sequence, title, hook, status, recipe_idea_json, product, product_id,
      pillar, category_cep, ws_matrix, context, vfo, strategic_angle, video_id, tenant_id, visual_action
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    row1Id, testPlannerId, 1, idea1.title, idea1.hook, 'planned', JSON.stringify(idea1),
    idea1.primary_product_name, idea1.primary_product_id,
    'Recipe Campaign', 'minuman', 'Resep & Tutorial', idea1.title, 'Kreasi Praktis', 'Resep Cepat', 'REC-001', testTenantId, idea1.visual_highlight
  );

  await db.prepare(`
    INSERT INTO content_planner_rows (
      id, planner_id, sequence, title, hook, status, recipe_idea_json, product, product_id,
      pillar, category_cep, ws_matrix, context, vfo, strategic_angle, video_id, tenant_id, visual_action
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    row2Id, testPlannerId, 2, idea2.title, idea2.hook, 'planned', JSON.stringify(idea2),
    idea2.primary_product_name, idea2.primary_product_id,
    'Recipe Campaign', 'minuman', 'Resep & Tutorial', idea2.title, 'Kreasi Praktis', 'Resep Cepat', 'REC-002', testTenantId, idea2.visual_highlight
  );

  // 3. Execute ingest
  const result = await ingestRecipePlannerToPillarCampaign({
    plannerId: testPlannerId,
    tenantId: testTenantId
  });

  assert.equal(result.success, true);
  assert.ok(result.campaign_id, 'Must return campaign_id');
  assert.equal(result.item_count, 2, 'Must ingest 2 items');
  assert.equal(result.ingested_count, 2, 'Must match ingested_count');
  assert.equal(result.campaign?.id, result.campaign_id);

  // 4. Verify created items in database
  const createdItems = await db.prepare('SELECT * FROM pillar_campaign_items WHERE campaign_id = ?').all(result.campaign_id);
  assert.equal(createdItems.length, 2);
  assert.equal(createdItems[0].generation_status, 'pending');

  // Clean up
  await db.prepare('DELETE FROM pillar_campaign_items WHERE campaign_id = ?').run(result.campaign_id);
  await db.prepare('DELETE FROM pillar_campaigns WHERE id = ?').run(result.campaign_id);
  await db.prepare('DELETE FROM content_planner_rows WHERE planner_id = ?').run(testPlannerId);
  await db.prepare('DELETE FROM content_planners WHERE id = ?').run(testPlannerId);
});

test('ingestRecipePlannerToPillarCampaign hydrates recipe_warm_home_asmr_omni4 no_vo & recipe_visual_style and preserves caller overrides', async () => {
  const db = getDb();
  const ts = Date.now();
  const testPlannerId = `test_pln_warm_${ts}`;
  const testPlannerId2 = `test_pln_warm2_${ts}`;
  const testTenantId = 'default_tenant';

  for (const [pid, rid] of [[testPlannerId, `cpr_warm_${ts}_1`], [testPlannerId2, `cpr_warm2_${ts}_1`]]) {
    await db.prepare(`
      INSERT INTO content_planners (
        id, title, account_name, planner_focus, recipe_config_json, products_snapshot_json, status, target_audience, tenant_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      pid,
      'Test Warm Home Recipe Ingest',
      'culinary_test_account',
      'recipe_campaign',
      JSON.stringify({ category: 'kue', product_ids: [] }),
      JSON.stringify([]),
      'planned',
      'genz_casual',
      testTenantId
    );

    const idea = {
      title: 'Cookie Pie Lumer',
      category: 'kue',
      hook: 'Cookie Pie Lumer!',
      visual_highlight: 'Golden spoon breaking warm cookie pie'
    };

    await db.prepare(`
      INSERT INTO content_planner_rows (
        id, planner_id, sequence, title, hook, status, recipe_idea_json,
        pillar, category_cep, ws_matrix, context, vfo, strategic_angle, video_id, tenant_id, visual_action
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      rid, pid, 1, idea.title, idea.hook, 'planned', JSON.stringify(idea),
      'Recipe Campaign', 'kue', 'Resep & Tutorial', idea.title, 'Kreasi Praktis', 'Resep Cepat', 'REC-WARM-1', testTenantId, idea.visual_highlight
    );
  }

  const createdCampaignIds = [];
  try {
    const warmRes = await ingestRecipePlannerToPillarCampaign({
      plannerId: testPlannerId,
      tenantId: testTenantId,
      globalSettings: {
        operator_preset_key: 'recipe_warm_home_asmr_omni4',
        local_scheduler: 0
      }
    });
    createdCampaignIds.push(warmRes.campaign_id);

    const warmCampaign = await db.prepare('SELECT * FROM pillar_campaigns WHERE id = ?').get(warmRes.campaign_id);
    const warmItems = await db.prepare('SELECT * FROM pillar_campaign_items WHERE campaign_id = ?').all(warmRes.campaign_id);
    const warmPayload = JSON.parse(warmItems[0].row_creative_payload);

    assert.equal(warmCampaign.audio_engine_mode, 'no_vo');
    assert.equal(Number(warmCampaign.enable_tts), 0);
    assert.equal(warmCampaign.no_vo_audio_bed, 'native_sfx_ambience');
    assert.equal(warmCampaign.on_screen_text_mode, 'short_caption_overlay');
    assert.equal(Number(warmCampaign.target_clips_count), 8);
    assert.equal(Number(warmCampaign.clip_duration), 4);
    assert.equal(Number(warmCampaign.enable_motion_text), 1);
    assert.equal(warmCampaign.motion_text_style, 'minimal_white');
    assert.equal(warmCampaign.motion_text_position, 'top');
    assert.equal(warmPayload.recipe_visual_style, 'warm_home_close_sequential');

    // T6: caller overrides win over preset hydrated defaults
    const overrideRes = await ingestRecipePlannerToPillarCampaign({
      plannerId: testPlannerId2,
      tenantId: testTenantId,
      globalSettings: {
        operator_preset_key: 'recipe_campaign',
        approval_mode: 'start_frames',
        scheduler_pause_at: 'glabs',
        local_scheduler: 0
      }
    });
    createdCampaignIds.push(overrideRes.campaign_id);

    const overrideCampaign = await db.prepare('SELECT * FROM pillar_campaigns WHERE id = ?').get(overrideRes.campaign_id);
    assert.equal(overrideCampaign.approval_mode, 'start_frames');
    assert.equal(overrideCampaign.scheduler_pause_at, 'glabs');
    assert.equal(overrideCampaign.audio_engine_mode, 'minimax_tts');
  } finally {
    for (const cid of createdCampaignIds) {
      await db.prepare('DELETE FROM pillar_campaign_items WHERE campaign_id = ?').run(cid);
      await db.prepare('DELETE FROM pillar_campaigns WHERE id = ?').run(cid);
    }
    for (const pid of [testPlannerId, testPlannerId2]) {
      await db.prepare('DELETE FROM content_planner_rows WHERE planner_id = ?').run(pid);
      await db.prepare('DELETE FROM content_planners WHERE id = ?').run(pid);
    }
  }
});
