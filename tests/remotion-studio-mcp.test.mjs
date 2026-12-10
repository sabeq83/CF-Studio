process.env.DISABLE_AUTO_MIGRATIONS = 'true';
process.env.DISABLE_STARTUP_DB_CACHES = 'true';
process.env.ENABLE_BACKGROUND_SERVICES = 'false';

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

import {
  listRemotionTemplates,
  validateRemotionStoryboard,
  computeRemotionTimeline,
  ALLOWED_MEDIA_MODES,
  ALLOWED_BACKDROP_VARIANTS,
  ALLOWED_CAMERA_MOTIONS
} from '../lib/remotion-guard.js';
import {
  extractWordLevelCaptions,
  parseWhisperJsonOutput,
  wordTimingsToCaptions
} from '../lib/remotion-captions.js';
import { SFX_DEFINITIONS } from '../scripts/generate-remotion-sfx.mjs';
import { claimNextQueuedRemotionProject } from '../lib/remotion-repository.js';
import {
  generateVideoContactSheet,
  getRemotionBundle,
  renderModularRemotionVideo
} from '../lib/remotion-engine.js';
import {
  runRemotionWorkerTick,
  enrichStoryboardWithProductAssets
} from '../lib/remotion-worker.js';
import {
  enforceRemotionApprovalGate,
  resolveRemotionPayloadForSchedule
} from '../lib/publishing-service.js';
import { exportAdPack } from '../lib/ad-pack-service.js';
import { PT_GIM_CAROUSEL_IDENTITY_SEEDS, LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS } from '../lib/carousel-defaults.js';
import { MCP_TOOL_CATALOG_PREVIEW } from '../lib/operator-credentials-admin.js';
import { createCfStudioServer } from '../apps/mcp/tools.mjs';
import { closePgPool } from '../lib/db-pg.js';

const execFileAsync = promisify(execFile);

async function setupMcpClient(handler) {
  const calls = [];
  const mockRequest = async (reqPath, opts = {}) => {
    calls.push({ path: reqPath, opts });
    return handler(reqPath, opts);
  };
  const server = createCfStudioServer(mockRequest);
  const client = new Client({ name: 'test-wave3-client', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return {
    client,
    calls,
    async close() {
      await Promise.all([client.close(), server.close()]);
    }
  };
}

test('Remotion Modular v2 Templates, Storyboard Validation & Claim Guard', () => {
  const tplList = listRemotionTemplates();
  const keys = tplList.templates.map(t => t.key);
  assert.deepEqual(keys, ['ExplainerModularV1', 'HybridClipOverlayV1', 'ProductQuickSpecV1']);
  assert.ok(tplList.legacy_compositions.includes('GarliBeeExplainer'));
  assert.deepEqual(tplList.aspect_ratios.map(a => a.key), ['9:16', '4:5']);

  const identity = {
    ...LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS[0],
    config_json: {
      ...LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS[0].config_json,
      no_price_in_ads: true,
      forbidden_phrases: ['dijamin kerja', '100% lolos']
    }
  };
  const productMeta = {
    ad_rules: { forbidden_claims: ['pasti diterima BUMN'] }
  };

  // Valid ExplainerModularV1 storyboard passes
  const validRes = validateRemotionStoryboard({
    title: 'Kenapa CV Tidak Terbaca ATS',
    compositionKey: 'ExplainerModularV1',
    aspectRatios: ['9:16', '4:5'],
    purpose: 'paid_ad',
    identity,
    productMeta,
    storyboard: {
      captionMode: 'keyword_only',
      scenes: [
        {
          type: 'hook_card',
          eyebrow: 'SCREENING CV',
          title: 'Format Dua Kolom Sering Terpotong',
          voText: 'Format CV dua kolom sering membingungkan sistem screening.'
        },
        {
          type: 'brand_cta',
          title: 'Kit CV Tertarget',
          ctaText: 'Intip isi lengkapnya di bio',
          voText: 'Cek template rapi siap pakai melalui tautan di bio.'
        }
      ]
    }
  });
  assert.equal(validRes.passed, true, `Unexpected validation issues: ${JSON.stringify(validRes.issues)}`);

  // Blocks em-dash, price in paid_ad, forbidden claim, and unsafe zone
  const invalidRes = validateRemotionStoryboard({
    title: 'Promo Kilat — Spesial',
    compositionKey: 'ProductQuickSpecV1',
    aspectRatios: ['9:16'],
    purpose: 'paid_ad',
    identity,
    productMeta,
    storyboard: {
      safe_zone_override: 'unsafe',
      scenes: [
        {
          type: 'hook_card',
          title: 'Cuma Rp 79.000 pasti diterima BUMN',
          voText: 'Daftar sekarang juga.'
        },
        {
          type: 'brand_cta',
          title: 'Tawaran Terbatas',
          voText: 'Klik link di bawah.'
        }
      ]
    }
  });
  assert.equal(invalidRes.passed, false);
  assert.ok(invalidRes.issues.some(i => i.rule === 'NO_EM_DASH'));
  assert.ok(invalidRes.issues.some(i => i.rule === 'NO_PRICE_IN_ADS'));
  assert.ok(invalidRes.issues.some(i => i.rule === 'FORBIDDEN_PHRASE'));
  assert.ok(invalidRes.issues.some(i => i.rule === 'UNSAFE_ZONE_CONFIG'));
});

test('Timeline Calculator: Draft Estimation vs Final ffprobe Audio Sync', () => {
  const scenes = [
    { type: 'hook_card', title: 'Hook', voText: 'Satu dua tiga empat lima enam tujuh delapan' },
    { type: 'brand_cta', title: 'CTA', voText: 'Sembilan sepuluh sebelas dua belas tiga belas' }
  ];

  const draftTimeline = computeRemotionTimeline({ scenes, voMode: 'draft', fps: 30 });
  assert.equal(draftTimeline.voMode, 'draft');
  assert.equal(draftTimeline.timelineScenes.length, 2);
  assert.equal(draftTimeline.timelineScenes[0].startFrame, 0);
  assert.ok(draftTimeline.timelineScenes[1].startFrame === draftTimeline.timelineScenes[0].durationFrames);
  assert.ok(draftTimeline.timelineScenes[0].words.length === 8);

  const finalTimeline = computeRemotionTimeline({
    scenes,
    voMode: 'final',
    fps: 30,
    measuredSegments: [
      { durationSec: 3.1, padSec: 0.25, audioUrl: 'data:audio/mpeg;base64,QQ==' },
      { durationSec: 4.4, padSec: 0.25, audioUrl: 'data:audio/mpeg;base64,Qg==' }
    ]
  });
  assert.equal(finalTimeline.voMode, 'final');
  // 3.1 + 0.25 = 3.35s => ceil(100.5) = 101 frames
  assert.equal(finalTimeline.timelineScenes[0].durationFrames, 101);
  // 4.4 + 0.25 = 4.65s => ceil(139.5) = 140 frames
  assert.equal(finalTimeline.timelineScenes[1].durationFrames, 140);
  assert.equal(finalTimeline.totalFrames, 241);
  assert.equal(finalTimeline.timelineScenes[0].audioUrl, 'data:audio/mpeg;base64,QQ==');
});

test('FIFO Queue Strict Concurrency: 1 (DB Active Lock & In-Process Mutex)', async () => {
  // 1. DB guard skips claim when another row is currently 'rendering'
  const dbBusyResult = await claimNextQueuedRemotionProject({
    queryFn: async (sql) => {
      if (sql.includes("WHERE render_status = 'rendering' LIMIT 1")) {
        return { rowCount: 1, rows: [{ id: 'rem_busy_1' }] };
      }
      return { rowCount: 0, rows: [] };
    }
  });
  assert.equal(dbBusyResult, null);

  // 2. DB claims oldest FIFO queued job when idle
  let claimedOrderClause = '';
  const dbIdleResult = await claimNextQueuedRemotionProject({
    workerId: 'test_worker',
    queryFn: async (sql) => {
      if (sql.includes('ORDER BY created_at ASC')) {
        claimedOrderClause = sql;
        return { rowCount: 1, rows: [{ id: 'rem_oldest_1', render_status: 'queued' }] };
      }
      if (sql.includes("SET render_status = 'rendering'")) {
        return { rowCount: 1, rows: [{ id: 'rem_oldest_1', render_status: 'rendering', render_progress_pct: 5 }] };
      }
      return { rowCount: 0, rows: [] };
    }
  });
  assert.ok(claimedOrderClause.includes('ORDER BY created_at ASC'));
  assert.equal(dbIdleResult?.id, 'rem_oldest_1');
  assert.equal(dbIdleResult?.render_status, 'rendering');

  // 3. Concurrent tick mutex guarantees only 1 job executes simultaneously
  let releaseFirst;
  const firstGate = new Promise(resolve => { releaseFirst = resolve; });
  const firstRun = runRemotionWorkerTick({
    claimFn: async () => ({ id: 'rem_concurrent_1' }),
    processFn: async (proj) => {
      await firstGate;
      return proj;
    }
  });
  const secondRun = await runRemotionWorkerTick({
    claimFn: async () => ({ id: 'rem_concurrent_2' }),
    processFn: async (proj) => proj
  });
  assert.equal(secondRun.skipped, true);
  assert.equal(secondRun.reason, 'worker_busy');
  releaseFirst();
  const firstOutcome = await firstRun;
  assert.equal(firstOutcome.processed, true);
});

test('Hard Approval Gate (409 REMOTION_NOT_APPROVED) & Ad Pack Export Integration', async () => {
  assert.throws(
    () => enforceRemotionApprovalGate({
      remotionProject: { id: 'rem_1', approval_status: 'pending_approval' },
      publishMode: 'live'
    }),
    { code: 'REMOTION_NOT_APPROVED', status: 409 }
  );

  // Draft allowed cleanly
  assert.equal(
    enforceRemotionApprovalGate({
      remotionProject: { id: 'rem_1', approval_status: 'pending_approval' },
      publishMode: 'draft'
    }).allowed,
    true
  );

  // Approved resolves ratio URL cleanly
  const resolved = await resolveRemotionPayloadForSchedule({
    tenantId: 'tnt_test',
    rawBody: {
      content_id: 'rem_approved_1',
      publish_mode: 'live',
      aspect_ratio: '4:5',
      account_ids: ['acc_ig_1']
    },
    queryFn: async () => ({
      rows: [{
        id: 'rem_approved_1',
        tenant_id: 'tnt_test',
        brand_id: 'brand_kk',
        title: 'Explainer Modular 1',
        storyboard_json: { caption: 'Caption video modular' },
        output_urls_json: {
          '9:16': '/uploads/remotion/tnt_test/rem_approved_1/video-9x16.mp4',
          '4:5': '/uploads/remotion/tnt_test/rem_approved_1/video-4x5.mp4'
        },
        content_flow_ids_json: {
          '9:16': 'cf_rem_approved_1_9x16',
          '4:5': 'cf_rem_approved_1_4x5'
        },
        approval_status: 'approved',
        render_status: 'rendered'
      }]
    })
  });
  assert.equal(resolved.media_type, 'video');
  assert.equal(resolved.media_url, '/uploads/remotion/tnt_test/rem_approved_1/video-4x5.mp4');
  assert.equal(resolved.caption, 'Caption video modular');

  // exportAdPack rejects unapproved remotion project
  await assert.rejects(
    () => exportAdPack(
      {
        tenantId: 'tnt_test',
        brandId: 'brand_kk',
        productId: 'prod_kit_cv',
        packName: 'Pack Video Pending',
        remotionIds: ['rem_pending_1']
      },
      {
        queryFn: async (sql) => {
          if (sql.includes('FROM remotion_projects')) {
            return {
              rows: [{
                id: 'rem_pending_1',
                tenant_id: 'tnt_test',
                brand_id: 'brand_kk',
                product_id: 'prod_kit_cv',
                composition_key: 'ExplainerModularV1',
                output_urls_json: { '9:16': '/uploads/remotion/v916.mp4' },
                approval_status: 'pending_approval'
              }]
            };
          }
          return { rows: [] };
        }
      }
    ),
    { code: 'REMOTION_NOT_APPROVED', status: 409 }
  );

  // exportAdPack stages dual-ratio MP4s once approved
  const exported = await exportAdPack(
    {
      tenantId: 'tnt_test',
      brandId: 'brand_kk',
      productId: 'prod_kit_cv',
      packName: 'Pack Video Dual Ratio',
      angleTag: 'ats_pain',
      remotionIds: ['rem_approved_1']
    },
    {
      queryFn: async (sql, params) => {
        if (sql.includes('FROM remotion_projects')) {
          return {
            rows: [{
              id: 'rem_approved_1',
              tenant_id: 'tnt_test',
              brand_id: 'brand_kk',
              product_id: 'prod_kit_cv',
              composition_key: 'ExplainerModularV1',
              angle_tag: 'ats_pain',
              output_urls_json: {
                '9:16': '/uploads/remotion/tnt_test/rem_approved_1/video-9x16.mp4',
                '4:5': '/uploads/remotion/tnt_test/rem_approved_1/video-4x5.mp4'
              },
              approval_status: 'approved'
            }]
          };
        }
        if (sql.includes('FROM product_extractions')) {
          return {
            rows: [{
              id: 'prod_kit_cv',
              product_name: 'Kit CV Tertarget',
              product_meta_json: { funnel: { lp_url: 'https://kawankarier.id/kit-cv' } }
            }]
          };
        }
        if (sql.includes('INSERT INTO ad_creative_packs')) {
          return { rows: [{ id: params[0], status: 'exported' }] };
        }
        return { rows: [] };
      },
      stageToDriveFn: async (job) => ({
        fileId: `gdrive_${job.content_id}`,
        directDownloadUrl: `https://drive.usercontent.google.com/download?id=gdrive_${job.content_id}&export=download`,
        reused: false
      })
    }
  );
  assert.equal(exported.status, 'exported');
  assert.equal(exported.manifest.asset_count, 2);
  assert.equal(exported.manifest.drive_urls[0].format, 'remotion_video');
  assert.equal(exported.manifest.drive_urls[0].aspect_ratio, '9:16');
  assert.equal(exported.manifest.drive_urls[1].aspect_ratio, '4:5');
  assert.equal(exported.manifest.lp_url, 'https://kawankarier.id/kit-cv');
});

test('Local Draft Render Smoke Test (9:16 & 4:5 MP4 + kontak-video.png)', async () => {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'cf-remotion-smoke-'));
  try {
    const scenes = [
      {
        type: 'hook_card',
        eyebrow: 'UJI RENDER DRAFT',
        headline: 'Insulasi Akustik Ruang Rapat',
        highlightWord: 'Presisi',
        voText: 'Insulasi akustik ruang rapat yang presisi.',
        durationSec: 2.0
      },
      {
        type: 'brand_cta',
        title: 'Ruang Akustik ID',
        ctaText: 'Konsultasi di Bio',
        voText: 'Konsultasi gratis melalui tautan bio.',
        durationSec: 2.0
      }
    ];
    const timeline = computeRemotionTimeline({ scenes, voMode: 'draft', fps: 30 });
    const identity = PT_GIM_CAROUSEL_IDENTITY_SEEDS[0];

    const out916 = path.join(tmpDir, 'video-9x16.mp4');
    const out45 = path.join(tmpDir, 'video-4x5.mp4');

    const res916 = await renderModularRemotionVideo({
      compositionId: 'ExplainerModularV1',
      aspectRatio: '9:16',
      outputPath: out916,
      inputProps: {
        brandIdentity: identity,
        aspectRatio: '9:16',
        fps: timeline.fps,
        totalFrames: timeline.totalFrames,
        captionMode: 'keyword_only',
        scenes: timeline.timelineScenes
      }
    });
    assert.equal(res916.success, true);
    assert.equal(res916.width, 1080);
    assert.equal(res916.height, 1920);
    assert.ok(fs.statSync(out916).size > 10000);

    const res45 = await renderModularRemotionVideo({
      compositionId: 'ExplainerModularV1',
      aspectRatio: '4:5',
      outputPath: out45,
      inputProps: {
        brandIdentity: identity,
        aspectRatio: '4:5',
        fps: timeline.fps,
        totalFrames: timeline.totalFrames,
        captionMode: 'keyword_only',
        scenes: timeline.timelineScenes
      }
    });
    assert.equal(res45.success, true);
    assert.equal(res45.width, 1080);
    assert.equal(res45.height, 1350);
    assert.ok(fs.statSync(out45).size > 10000);

    // Verify 4:5 stream dimensions via ffprobe
    const { stdout: probe45 } = await execFileAsync('ffprobe', [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height',
      '-of', 'csv=p=0:s=x',
      out45
    ]);
    assert.equal(probe45.trim(), '1080x1350');

    // Verify kontak-video.png generation
    const kontakPath = path.join(tmpDir, 'kontak-video.png');
    const kontak = await generateVideoContactSheet({
      videoPath: out916,
      timelineScenes: timeline.timelineScenes,
      fps: timeline.fps,
      totalDurationSec: timeline.totalDurationSec,
      outputPath: kontakPath
    });
    assert.equal(kontak.frameCount, 2);
    const kontakBuf = await fsp.readFile(kontakPath);
    assert.equal(kontakBuf[0], 0x89);
    assert.equal(kontakBuf[1], 0x50);
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
});

test('MCP Wave 3 Tools Registration, Catalog Preview & Dispatch', async () => {
  for (const name of [
    'cf_list_remotion_templates',
    'cf_create_remotion_video',
    'cf_get_remotion_job_status',
    'cf_approve_remotion_video'
  ]) {
    assert.ok(MCP_TOOL_CATALOG_PREVIEW.includes(name), `${name} wajib ada di MCP_TOOL_CATALOG_PREVIEW`);
  }

  const { client, calls, close } = await setupMcpClient(async (reqPath, opts) => {
    return { success: true, path: reqPath, body: opts?.body || null };
  });

  try {
    const listed = await client.listTools();
    const names = new Set(listed.tools.map(t => t.name));
    for (const expected of [
      'cf_list_remotion_templates',
      'cf_create_remotion_video',
      'cf_get_remotion_job_status',
      'cf_approve_remotion_video'
    ]) {
      assert.ok(names.has(expected), `Tool MCP ${expected} harus terdaftar`);
    }

    await client.callTool({ name: 'cf_list_remotion_templates', arguments: {} });
    assert.ok(calls.some(c => c.path === '/api/operator/v2/remotion/templates'));

    await client.callTool({
      name: 'cf_create_remotion_video',
      arguments: {
        brand_id: 'brand_kk',
        composition_key: 'ExplainerModularV1',
        aspect_ratios: ['9:16', '4:5'],
        title: 'Explainer CV',
        vo_mode: 'draft',
        storyboard: {
          scenes: [
            { type: 'hook_card', title: 'Hook', voText: 'Halo dunia' },
            { type: 'brand_cta', title: 'Brand', voText: 'Cek bio' }
          ]
        }
      }
    });
    assert.ok(calls.some(c => c.path === '/api/operator/v2/remotion/videos' && c.opts.method === 'POST'));

    await client.callTool({
      name: 'cf_get_remotion_job_status',
      arguments: { remotion_id: 'rem_abc_1' }
    });
    assert.ok(calls.some(c => c.path === '/api/operator/v2/remotion/videos/rem_abc_1'));

    await client.callTool({
      name: 'cf_approve_remotion_video',
      arguments: { remotion_id: 'rem_abc_1', action: 'approve' }
    });
    assert.ok(calls.some(c => c.path === '/api/operator/v2/remotion/videos/rem_abc_1/approve' && c.opts.body.action === 'approve'));
  } finally {
    await close();
  }
});

test('HybridClipOverlayV1 phone_frame guard: metadata, media_mode validation, and top_chip Claim Guard', () => {
  assert.deepEqual(ALLOWED_MEDIA_MODES, ['fullscreen', 'phone_frame']);
  const tplList = listRemotionTemplates();
  const hybrid = tplList.templates.find(item => item.key === 'HybridClipOverlayV1');
  assert.ok(hybrid);
  assert.deepEqual(hybrid.supported_media_modes, ['fullscreen', 'phone_frame']);
  assert.deepEqual(hybrid.scene_schema_hint?.required, ['voText']);
  assert.ok(hybrid.scene_schema_hint?.optional.includes('media_mode'));
  assert.ok(hybrid.scene_schema_hint?.optional.includes('backdrop_clip_url'));
  assert.ok(hybrid.scene_schema_hint?.optional.includes('top_chip'));

  const baseIdentity = {
    ...LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS[0],
    config_json: {
      ...LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS[0].config_json,
      no_price_in_ads: true,
      forbidden_phrases: ['dijamin kerja', '100% lolos', 'solusi terbaik #1']
    }
  };

  const valid = validateRemotionStoryboard({
    title: 'Demo Phone Frame Valid',
    compositionKey: 'HybridClipOverlayV1',
    aspectRatios: ['4:5', '9:16'],
    purpose: 'paid_ad',
    identity: baseIdentity,
    storyboard: {
      scenes: [
        {
          media_mode: 'phone_frame',
          clip_url: 'https://example.com/screen.mp4',
          backdrop_clip_url: 'https://example.com/backdrop.mp4',
          top_chip: 'Tampilan Stok Real-Time',
          top_chip_tone: 'danger',
          voText: 'Lihat stok langsung dari dashboard harian.'
        },
        {
          media_mode: 'phone_frame',
          clip_url: 'https://example.com/screen-2.png',
          overlay_type: 'brand_cta',
          title: 'Mulai Rapikan Stok',
          ctaText: 'Pelajari sekarang',
          voText: 'Semua tercatat rapi per transaksi.'
        }
      ]
    }
  });
  assert.equal(valid.passed, true, JSON.stringify(valid.issues));

  const invalidMode = validateRemotionStoryboard({
    title: 'Demo Invalid Media Mode',
    compositionKey: 'HybridClipOverlayV1',
    aspectRatios: ['9:16'],
    purpose: 'organic',
    identity: baseIdentity,
    storyboard: {
      scenes: [
        {
          media_mode: 'floating_tablet',
          voText: 'Mode media tidak valid harus ditolak.'
        }
      ]
    }
  });
  assert.equal(invalidMode.passed, false);
  assert.ok(invalidMode.issues.some(i => i.rule === 'REMOTION_MEDIA_MODE_INVALID'));

  const priceChip = validateRemotionStoryboard({
    title: 'Demo Price In Chip',
    compositionKey: 'HybridClipOverlayV1',
    aspectRatios: ['4:5'],
    purpose: 'paid_ad',
    identity: baseIdentity,
    storyboard: {
      scenes: [
        {
          media_mode: 'phone_frame',
          top_chip: 'Cuma Rp49rb per bulan',
          voText: 'Pantau usaha harian lebih praktis.'
        }
      ]
    }
  });
  assert.equal(priceChip.passed, false);
  assert.ok(priceChip.issues.some(i => i.rule === 'NO_PRICE_IN_ADS'));

  const forbiddenChip = validateRemotionStoryboard({
    title: 'Demo Forbidden Chip',
    compositionKey: 'HybridClipOverlayV1',
    aspectRatios: ['9:16'],
    purpose: 'organic',
    identity: baseIdentity,
    storyboard: {
      scenes: [
        {
          media_mode: 'phone_frame',
          top_chip: 'Solusi terbaik #1',
          voText: 'Catat arus kas harian tanpa repot.'
        }
      ]
    }
  });
  assert.equal(forbiddenChip.passed, false);
  assert.ok(forbiddenChip.issues.some(i => i.rule === 'FORBIDDEN_PHRASE'));
});

test('HybridClipOverlayV1 phone_frame renders cleanly in 4:5 and 9:16 via Remotion bundle', async (t) => {
  const execFileAsync = promisify(execFile);
  const ffmpegProbe = await execFileAsync('ffmpeg', ['-version']).catch(() => null);
  if (!ffmpegProbe) {
    t.skip('ffmpeg unavailable in environment');
    return;
  }

  const bundleUrl = await getRemotionBundle(true);
  assert.ok(typeof bundleUrl === 'string' && bundleUrl.length > 0);

  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'cf-remotion-phone-frame-'));
  const tinyPngDataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGP8z4ADMDKQCQA9QgH/V3kE6QAAAABJRU5ErkJggg==';
  const baseIdentity = {
    ...LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS[0],
    logo_url: tinyPngDataUri
  };

  try {
    const rawScenes = [
      {
        id: 'scene-1',
        media_mode: 'phone_frame',
        clip_url: tinyPngDataUri,
        backdrop_clip_url: tinyPngDataUri,
        top_chip: 'Pantau Stok Harian',
        top_chip_tone: 'primary',
        voText: 'Pantau stok usaha lebih rapi setiap hari.',
        durationSec: 1.0
      },
      {
        id: 'scene-2',
        media_mode: 'phone_frame',
        clip_url: tinyPngDataUri,
        overlay_type: 'brand_cta',
        top_chip: 'Catatan Otomatis',
        top_chip_tone: 'danger',
        title: 'Rapikan Pencatatan',
        ctaText: 'Coba Sekarang',
        voText: 'Laporan harian langsung tersusun otomatis.',
        durationSec: 1.0
      }
    ];
    const timeline = computeRemotionTimeline({ scenes: rawScenes, voMode: 'draft', fps: 30 });

    const ratios = [
      { key: '4:5', width: 1080, height: 1350, file: 'phone-frame-45.mp4' },
      { key: '9:16', width: 1080, height: 1920, file: 'phone-frame-916.mp4' }
    ];

    for (const ratio of ratios) {
      const outPath = path.join(tmpDir, ratio.file);
      const renderRes = await renderModularRemotionVideo({
        compositionId: 'HybridClipOverlayV1',
        aspectRatio: ratio.key,
        outputPath: outPath,
        inputProps: {
          brandIdentity: baseIdentity,
          aspectRatio: ratio.key,
          fps: timeline.fps,
          totalFrames: timeline.totalFrames,
          captionMode: 'keyword_only',
          scenes: timeline.timelineScenes
        }
      });
      assert.equal(renderRes.success, true);
      assert.equal(renderRes.width, ratio.width);
      assert.equal(renderRes.height, ratio.height);
      assert.equal(fs.existsSync(outPath), true, `${ratio.key} output should exist`);
      const { stdout } = await execFileAsync('ffprobe', [
        '-v', 'error',
        '-select_streams', 'v:0',
        '-show_entries', 'stream=width,height',
        '-of', 'json',
        outPath
      ]);
      const parsed = JSON.parse(stdout);
      assert.equal(parsed.streams?.[0]?.width, ratio.width);
      assert.equal(parsed.streams?.[0]?.height, ratio.height);
    }
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
});

test('Remotion Pro Polish v1: SFX WAVs exist (>1KB), Guard validates new fields & Captions Whisper + fallback work', async () => {
  const sfxDir = path.join(process.cwd(), 'public', 'assets', 'sfx');
  for (const def of SFX_DEFINITIONS) {
    const fp = path.join(sfxDir, def.filename);
    assert.equal(fs.existsSync(fp), true, `Missing SFX WAV: ${fp}`);
    assert.ok(fs.statSync(fp).size > 1024, `SFX WAV too small: ${fp}`);
  }

  assert.deepEqual(ALLOWED_BACKDROP_VARIANTS, ['grid_glow', 'particles', 'radar', 'minimal']);
  assert.deepEqual(ALLOWED_CAMERA_MOTIONS, ['zoom_in', 'zoom_out', 'pan_left', 'pan_right', 'static']);
  const tplList = listRemotionTemplates();
  for (const tpl of tplList.templates) {
    assert.equal(tpl.sfx_supported, true);
    assert.equal(tpl.whisper_captions_supported, true);
    assert.deepEqual(tpl.supported_backdrop_variants, ALLOWED_BACKDROP_VARIANTS);
    assert.deepEqual(tpl.supported_camera_motions, ALLOWED_CAMERA_MOTIONS);
  }
  const hybridTpl = tplList.templates.find(t => t.key === 'HybridClipOverlayV1');
  assert.ok(hybridTpl.supported_overlays.includes('counter_card'));
  assert.ok(hybridTpl.scene_schema_hint.optional.includes('counter'));
  assert.ok(hybridTpl.scene_schema_hint.optional.includes('backdrop_variant'));
  assert.ok(hybridTpl.scene_schema_hint.optional.includes('camera_motion'));

  const baseIdentity = {
    ...LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS[0],
    config_json: {
      ...LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS[0].config_json,
      no_price_in_ads: true,
      forbidden_phrases: ['dijamin untung']
    }
  };

  const validPro = validateRemotionStoryboard({
    title: 'Pro Polish Counter Card Valid',
    compositionKey: 'HybridClipOverlayV1',
    aspectRatios: ['4:5', '9:16'],
    purpose: 'paid_ad',
    identity: baseIdentity,
    storyboard: {
      scenes: [
        {
          overlay_type: 'counter_card',
          backdrop_variant: 'particles',
          camera_motion: 'zoom_in',
          sfx_enabled: true,
          counter: { label: 'Efisiensi Waktu Harian', from: 0, to: 85, format: 'percent', suffix: '' },
          voText: 'Hemat waktu pencatatan harian hingga delapan puluh lima persen.'
        },
        {
          overlay_type: 'brand_cta',
          title: 'Mulai Sekarang',
          ctaText: 'Pelajari Selengkapnya',
          voText: 'Cek fitur lengkapnya di tautan bio.'
        }
      ]
    }
  });
  assert.equal(validPro.passed, true, JSON.stringify(validPro.issues));

  const badCameraAndBackdrop = validateRemotionStoryboard({
    title: 'Invalid Motion and Backdrop',
    compositionKey: 'ExplainerModularV1',
    aspectRatios: ['9:16'],
    purpose: 'organic_post',
    identity: baseIdentity,
    storyboard: {
      scenes: [
        {
          type: 'hook_card',
          backdrop_variant: 'matrix_rain',
          camera_motion: 'barrel_roll',
          voText: 'Adegan satu tidak valid.'
        },
        {
          type: 'brand_cta',
          voText: 'Adegan dua valid.'
        }
      ]
    }
  });
  assert.equal(badCameraAndBackdrop.passed, false);
  assert.ok(badCameraAndBackdrop.issues.some(i => i.rule === 'REMOTION_BACKDROP_VARIANT_INVALID'));
  assert.ok(badCameraAndBackdrop.issues.some(i => i.rule === 'REMOTION_CAMERA_MOTION_INVALID'));

  const badCounterCopy = validateRemotionStoryboard({
    title: 'Counter Claim Violation',
    compositionKey: 'HybridClipOverlayV1',
    aspectRatios: ['4:5'],
    purpose: 'paid_ad',
    identity: baseIdentity,
    storyboard: {
      scenes: [
        {
          overlay_type: 'counter_card',
          counter: { label: 'Paket Rp99rb dijamin untung', from: 0, to: 100, format: 'percent' },
          voText: 'Hitung margin otomatis setiap transaksi.'
        },
        {
          overlay_type: 'brand_cta',
          voText: 'Coba gratis hari ini.'
        }
      ]
    }
  });
  assert.equal(badCounterCopy.passed, false);
  assert.ok(badCounterCopy.issues.some(i => i.rule === 'NO_PRICE_IN_ADS'));
  assert.ok(badCounterCopy.issues.some(i => i.rule === 'FORBIDDEN_PHRASE'));

  // Whisper JSON parser tests (OpenAI words[] & Whisper segments[].words[])
  const openaiParsed = parseWhisperJsonOutput({
    words: [
      { word: 'Catat', start: 0.0, end: 0.35 },
      { word: 'stok', start: 0.36, end: 0.72 },
      { word: 'harian', start: 0.73, end: 1.25 }
    ]
  });
  assert.equal(openaiParsed.length, 3);
  assert.equal(openaiParsed[1].word, 'stok');

  const localSegmentsParsed = parseWhisperJsonOutput({
    segments: [
      {
        words: [
          { word: 'Margin ', start: 0.0, end: 0.4, probability: 0.99 },
          { word: 'naik', start: 0.41, end: 0.85, probability: 0.97 }
        ]
      }
    ]
  });
  assert.equal(localSegmentsParsed.length, 2);
  assert.equal(localSegmentsParsed[0].word, 'Margin');

  const capList = wordTimingsToCaptions(openaiParsed, 0);
  assert.equal(capList.length, 3);
  assert.equal(capList[0].text, 'Catat');
  assert.equal(capList[1].text, ' stok');
  assert.equal(capList[1].startMs, 360);

  // Timeline attaches captions[] automatically alongside words[]
  const tl = computeRemotionTimeline({
    scenes: [
      { voText: 'Satu dua tiga', durationSec: 2.0 },
      { voText: 'Empat lima enam', durationSec: 2.0 }
    ],
    voMode: 'draft'
  });
  assert.ok(Array.isArray(tl.timelineScenes[0].captions) && tl.timelineScenes[0].captions.length === 3);

  // extractWordLevelCaptions: deterministic fallback when audio missing
  const fallbackRes = await extractWordLevelCaptions({
    audioPath: '/non-existent/audio.mp3',
    fallbackText: 'Catat arus kas otomatis setiap hari',
    durationSec: 3.0
  });
  assert.equal(fallbackRes.source, 'fallback:deterministic');
  assert.equal(fallbackRes.words.length, 6);
  assert.equal(fallbackRes.captions.length, 6);

  // extractWordLevelCaptions: OpenAI Whisper API mocked path when local binary missing
  const tmpWav = path.join(process.cwd(), 'public', 'assets', 'sfx', 'click.wav');
  const apiRes = await extractWordLevelCaptions({
    audioPath: tmpWav,
    fallbackText: 'Klik cepat',
    durationSec: 1.0,
    deps: {
      findBinaryFn: async () => null,
      openAiApiKey: 'TEST_MOCK_API_KEY',
      fetchFn: async () => ({
        ok: true,
        json: async () => ({
          words: [
            { word: 'Klik', start: 0.02, end: 0.32 },
            { word: 'cepat', start: 0.33, end: 0.88 }
          ]
        })
      })
    }
  });
  assert.equal(apiRes.source, 'openai:whisper-1');
  assert.equal(apiRes.captions[1].text, ' cepat');
});

test('Remotion Pro Polish v1 Smoke Render: HybridClipOverlayV1 (clip + phone_frame + counter_card + brand_cta, VO + SFX, 4:5 & 9:16 + kontak-video.png)', async (t) => {
  const execFileAsync = promisify(execFile);
  const ffmpegProbe = await execFileAsync('ffmpeg', ['-version']).catch(() => null);
  if (!ffmpegProbe) {
    t.skip('ffmpeg unavailable in environment');
    return;
  }

  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'cf-remotion-pro-polish-'));
  const tinyPngDataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGP8z4ADMDKQCQA9QgH/V3kE6QAAAABJRU5ErkJggg==';
  const voBuf = await fsp.readFile(path.join(process.cwd(), 'public', 'assets', 'sfx', 'ding.wav'));
  const voDataUri = `data:audio/wav;base64,${voBuf.toString('base64')}`;

  const baseIdentity = {
    ...LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS[0],
    logo_url: tinyPngDataUri
  };

  try {
    const rawScenes = [
      {
        id: 'sc1',
        clip_url: tinyPngDataUri,
        overlay_type: 'hook_card',
        backdrop_variant: 'particles',
        camera_motion: 'zoom_in',
        eyebrow: 'PRO POLISH V1',
        title: 'Monitor Stok Usaha Tanpa Tebak Angka',
        highlight_words: ['Monitor', 'Tanpa'],
        icon: 'sparkles',
        voText: 'Monitor stok usaha tanpa tebak angka lagi.',
        audioUrl: voDataUri,
        durationSec: 1.5
      },
      {
        id: 'sc2',
        media_mode: 'phone_frame',
        clip_url: tinyPngDataUri,
        backdrop_clip_url: tinyPngDataUri,
        top_chip: 'Tampilan Stok Real-Time',
        top_chip_tone: 'danger',
        voText: 'Semua pergerakan stok tampil otomatis.',
        audioUrl: voDataUri,
        durationSec: 1.5
      },
      {
        id: 'sc3',
        clip_url: tinyPngDataUri,
        overlay_type: 'counter_card',
        backdrop_variant: 'radar',
        counter: {
          label: 'Efisiensi Waktu Harian',
          from: 0,
          to: 85,
          format: 'percent',
          icon: 'trending-up'
        },
        progress_pct: 85,
        bars: [
          { label: 'Manual', value: 30 },
          { label: 'Sistem', value: 85 }
        ],
        voText: 'Hemat waktu kerja harian sampai delapan puluh lima persen.',
        audioUrl: voDataUri,
        durationSec: 1.5
      },
      {
        id: 'sc4',
        clip_url: tinyPngDataUri,
        overlay_type: 'brand_cta',
        title: 'Mulai Rapikan Bisnis Anda',
        ctaText: 'Coba Sekarang',
        voText: 'Klik tautan di bio sekarang juga.',
        audioUrl: voDataUri,
        durationSec: 1.5
      }
    ];

    const timeline = computeRemotionTimeline({ scenes: rawScenes, voMode: 'draft', fps: 30 });
    const ratios = [
      { key: '4:5', width: 1080, height: 1350, file: 'pro-polish-45.mp4' },
      { key: '9:16', width: 1080, height: 1920, file: 'pro-polish-916.mp4' }
    ];

    let primaryOutPath = '';
    for (const ratio of ratios) {
      const outPath = path.join(tmpDir, ratio.file);
      const res = await renderModularRemotionVideo({
        compositionId: 'HybridClipOverlayV1',
        aspectRatio: ratio.key,
        outputPath: outPath,
        inputProps: {
          brandIdentity: baseIdentity,
          aspectRatio: ratio.key,
          fps: timeline.fps,
          totalFrames: timeline.totalFrames,
          captionMode: 'full_caption',
          sfxEnabled: true,
          scenes: timeline.timelineScenes
        }
      });
      assert.equal(res.success, true);
      assert.equal(res.width, ratio.width);
      assert.equal(res.height, ratio.height);
      assert.ok(fs.statSync(outPath).size > 20000);

      const { stdout } = await execFileAsync('ffprobe', [
        '-v', 'error',
        '-show_entries', 'stream=codec_type,width,height',
        '-of', 'json',
        outPath
      ]);
      const probe = JSON.parse(stdout);
      const vStream = probe.streams?.find(s => s.codec_type === 'video');
      const aStream = probe.streams?.find(s => s.codec_type === 'audio');
      assert.equal(vStream?.width, ratio.width);
      assert.equal(vStream?.height, ratio.height);
      assert.ok(aStream, `Expected mixed VO + SFX audio stream in ${ratio.file}`);
      if (ratio.key === '9:16') primaryOutPath = outPath;
    }

    const contactSheetPath = path.join(tmpDir, 'kontak-video.png');
    const cs = await generateVideoContactSheet({
      videoPath: primaryOutPath,
      timelineScenes: timeline.timelineScenes,
      fps: timeline.fps,
      totalDurationSec: timeline.totalDurationSec,
      outputPath: contactSheetPath
    });
    assert.equal(fs.existsSync(contactSheetPath), true);
    assert.equal(cs.frameCount, 4);
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
});

test('enrichStoryboardWithProductAssets skips auto-fill demo_clips for counter_card, brand_cta, outro_cta, and explicit backdrop_variant', () => {
  const enriched = enrichStoryboardWithProductAssets(
    {
      scenes: [
        { overlay_type: 'hook_card', title: 'Regular scene gets clip', voText: 'Scene reguler.' },
        { overlay_type: 'counter_card', counter: { label: 'Margin', from: 0, to: 42, format: 'percent' }, voText: 'Counter scene.' },
        { overlay_type: 'brand_cta', title: 'CTA Brand', voText: 'CTA scene.' },
        { overlay_type: 'outro_cta', title: 'Outro', voText: 'Outro scene.' },
        { overlay_type: 'chips', backdrop_variant: 'particles', chips: ['A', 'B'], voText: 'Backdrop scene.' }
      ]
    },
    {
      compositionKey: 'HybridClipOverlayV1',
      purpose: 'paid_ad',
      productCtx: {
        demoClips: ['https://example.com/demo1.mp4', 'https://example.com/demo2.mp4']
      }
    }
  );

  assert.equal(enriched.scenes[0].clip_url, 'https://example.com/demo1.mp4');
  assert.equal(enriched.scenes[1].clip_url, undefined);
  assert.equal(enriched.scenes[2].clip_url, undefined);
  assert.equal(enriched.scenes[3].clip_url, undefined);
  assert.equal(enriched.scenes[4].clip_url, undefined);
});

test.after(async () => {
  await closePgPool().catch(() => {});
});
