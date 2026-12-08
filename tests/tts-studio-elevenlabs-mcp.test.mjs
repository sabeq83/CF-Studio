process.env.DISABLE_AUTO_MIGRATIONS = 'true';
process.env.DISABLE_STARTUP_DB_CACHES = 'true';
process.env.ENABLE_BACKGROUND_SERVICES = 'false';
process.env.PG_SEARCH_PATH = 'dev';

import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  getAudioExtForProvider,
  getMimeTypeForExt,
  getTtsVoiceCatalog,
  normalizeTtsRequestConfig,
  resolveTtsClipFilePath
} from '../lib/tts-studio-service.js';
import { interceptQuery } from '../lib/db.js';
import { closePgPool } from '../lib/db-pg.js';
import { tenantContext } from '../lib/tenant-context.js';
import { MCP_TOOL_CATALOG_PREVIEW } from '../lib/operator-credentials-admin.js';
import { createCfStudioServer } from '../apps/mcp/tools.mjs';

test.after(async () => {
  await closePgPool().catch(() => {});
});

async function setupTestMcpClient(handler) {
  const calls = [];
  const mockRequest = async (reqPath, opts = {}) => {
    calls.push({ path: reqPath, opts });
    return handler(reqPath, opts);
  };
  const server = createCfStudioServer(mockRequest);
  const client = new Client({ name: 'test-tts-client', version: '1.0.0' }, { capabilities: {} });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return {
    client,
    calls,
    close: async () => Promise.all([client.close(), server.close()])
  };
}

test('1. normalizeTtsRequestConfig clamps ElevenLabs ranges, resolves personas, and sets mp3', () => {
  const elId = normalizeTtsRequestConfig({
    provider: 'elevenlabs',
    language: 'id-ID',
    voice_persona: 'Maya',
    model: 'eleven_turbo_v2_5',
    speed: 2.0,
    stability: 1.5,
    similarity_boost: -0.2
  });
  assert.equal(elId.provider, 'elevenlabs');
  assert.equal(elId.voicePersona, 'U3dExJoUNcmTY5H6GMuG');
  assert.equal(elId.model, 'eleven_turbo_v2_5');
  assert.equal(elId.speed, 1.2);
  assert.equal(elId.stability, 1.0);
  assert.equal(elId.similarityBoost, 0.0);
  assert.equal(getAudioExtForProvider('elevenlabs'), 'mp3');
  assert.equal(getMimeTypeForExt('mp3'), 'audio/mpeg');

  const elCustom = normalizeTtsRequestConfig({
    provider: 'elevenlabs',
    language: 'en-US',
    custom_voice_id: 'customVoiceId12345'
  });
  assert.equal(elCustom.voicePersona, 'customVoiceId12345');

  const gem = normalizeTtsRequestConfig({ provider: 'gemini', speed: 0.2, volume: 2.0 });
  assert.equal(gem.speed, 0.5);
  assert.equal(gem.volume, 1.5);
  assert.equal(getAudioExtForProvider('gemini'), 'wav');
  assert.equal(getMimeTypeForExt('wav'), 'audio/wav');
});

test('2. getTtsVoiceCatalog exposes 14 ID + 14 EN ElevenLabs voices and 3 models', async () => {
  const catalog = await getTtsVoiceCatalog({ provider: 'elevenlabs' });
  assert.equal(catalog.provider, 'elevenlabs');
  assert.equal(catalog.catalog.models.length, 3);
  assert.equal(catalog.catalog.voices['id-ID'].length, 14);
  assert.equal(catalog.catalog.voices['en-US'].length, 14);
});

test('3. resolveTtsClipFilePath accepts uploads/temp and rejects path traversal', () => {
  const okUploads = resolveTtsClipFilePath('/uploads/tts-studio/tts_studio_1_clip_0.mp3');
  assert.ok(okUploads && okUploads.endsWith(path.join('public', 'uploads', 'tts-studio', 'tts_studio_1_clip_0.mp3')));

  const okTemp = resolveTtsClipFilePath('/temp/tts_studio_legacy.mp3');
  assert.ok(okTemp && okTemp.endsWith(path.join('public', 'temp', 'tts_studio_legacy.mp3')));

  assert.equal(resolveTtsClipFilePath('/../.env.local'), null);
  assert.equal(resolveTtsClipFilePath('../../etc/passwd'), null);
});

test('4. db.js interceptQuery enforces tenant_id isolation on tts_studio_batches', () => {
  const result = tenantContext.run('tnt_alpha', () => {
    return interceptQuery(
      "SELECT DISTINCT b.* FROM tts_studio_batches b JOIN tts_studio_clips c ON b.id = c.batch_id WHERE c.status = 'completed' ORDER BY b.created_at DESC",
      []
    );
  });
  assert.match(result.sql, /AND b\.tenant_id = \?/);
  assert.deepEqual(result.params, ['tnt_alpha']);
});

test('5. MCP server registers all 5 cf_tts_* tools and catalog preview includes them', async () => {
  for (const name of [
    'cf_tts_list_voices',
    'cf_tts_generate',
    'cf_tts_list_batches',
    'cf_tts_get_batch',
    'cf_tts_regenerate_clip'
  ]) {
    assert.ok(MCP_TOOL_CATALOG_PREVIEW.includes(name), `Expected ${name} in MCP_TOOL_CATALOG_PREVIEW`);
  }

  const prevPublicBase = process.env.CF_STUDIO_PUBLIC_BASE_URL;
  process.env.CF_STUDIO_PUBLIC_BASE_URL = 'http://100.95.245.55:5010';
  const { client, calls, close } = await setupTestMcpClient(async (reqPath, opts) => {
    if (reqPath === '/api/operator/v1/whoami') {
      return { success: true, operator: { tenant_id: 'tnt_test' } };
    }
    if (reqPath.startsWith('/api/v2/tts-studio/voices')) {
      return { success: true, provider: 'elevenlabs', catalog: { models: [], voices: {} } };
    }
    if (reqPath === '/api/v2/tts-studio/batches' && opts?.method === 'POST') {
      return {
        success: true,
        batch_id: 'ttsb_999',
        batch: { id: 'ttsb_999', provider_active: 'elevenlabs' },
        clips: [
          {
            id: 'ttsc_999_0',
            clip_index: 0,
            source_text: 'Halo dunia',
            audio_path: '/uploads/tts-studio/tts_studio_ttsb_999_clip_0.mp3',
            status: 'completed'
          }
        ]
      };
    }
    if (reqPath.startsWith('/api/v2/tts-studio/batches/ttsb_999/regenerate')) {
      return {
        success: true,
        batch_id: 'ttsb_999',
        clip: {
          id: 'ttsc_999_0',
          clip_index: 0,
          source_text: 'Teks baru',
          audio_path: '/uploads/tts-studio/tts_studio_ttsb_999_clip_0.mp3',
          status: 'completed'
        }
      };
    }
    if (reqPath.startsWith('/api/v2/tts-studio/batches/ttsb_999')) {
      return {
        success: true,
        batch: { id: 'ttsb_999' },
        clips: [
          {
            id: 'ttsc_999_0',
            clip_index: 0,
            audio_path: '/uploads/tts-studio/tts_studio_ttsb_999_clip_0.mp3',
            status: 'completed'
          }
        ]
      };
    }
    return { success: true, batches: [] };
  });

  try {
    const { tools } = await client.listTools();
    const names = new Set(tools.map(t => t.name));
    assert.ok(names.has('cf_tts_list_voices'));
    assert.ok(names.has('cf_tts_generate'));
    assert.ok(names.has('cf_tts_list_batches'));
    assert.ok(names.has('cf_tts_get_batch'));
    assert.ok(names.has('cf_tts_regenerate_clip'));

    const genRes = await client.callTool({
      name: 'cf_tts_generate',
      arguments: {
        clips: ['Halo dunia'],
        provider: 'elevenlabs',
        voice_persona: 'Zan',
        expected_tenant_id: 'tnt_test'
      }
    });
    const genPayload = genRes.structuredContent;
    assert.equal(genPayload.success, true);
    assert.equal(genPayload.clips[0].audio_url, 'http://100.95.245.55:5010/uploads/tts-studio/tts_studio_ttsb_999_clip_0.mp3');
    assert.equal(genPayload.clips[0].download_api_path, '/api/v2/tts-studio/batches/ttsb_999/clips/0/audio');

    const mismatchRes = await client.callTool({
      name: 'cf_tts_generate',
      arguments: {
        clips: ['Halo'],
        expected_tenant_id: 'tnt_other'
      }
    });
    assert.equal(mismatchRes.isError, true);
    assert.equal(mismatchRes.structuredContent.error_code, 'TENANT_MISMATCH');

    const regenRes = await client.callTool({
      name: 'cf_tts_regenerate_clip',
      arguments: {
        batch_id: 'ttsb_999',
        clip_index: 0,
        text: 'Teks baru'
      }
    });
    assert.equal(regenRes.structuredContent.clip.audio_url, 'http://100.95.245.55:5010/uploads/tts-studio/tts_studio_ttsb_999_clip_0.mp3');
    assert.ok(calls.some(c => c.path.startsWith('/api/v2/tts-studio/batches/ttsb_999/regenerate')));
  } finally {
    if (prevPublicBase === undefined) delete process.env.CF_STUDIO_PUBLIC_BASE_URL;
    else process.env.CF_STUDIO_PUBLIC_BASE_URL = prevPublicBase;
    await close();
  }
});
