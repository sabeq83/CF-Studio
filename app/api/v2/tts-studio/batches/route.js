import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { listTtsBatchesForApi, synthesizeTtsBatch } from '@/lib/tts-studio-service';

export const dynamic = 'force-dynamic';

export const GET = withTenantContext(async (req, _ctx, user) => {
  try {
    const url = new URL(req.url);
    const provider = url.searchParams.get('provider') || undefined;
    const limit = url.searchParams.get('limit') || 20;
    const includeClips = url.searchParams.get('include_clips') === 'true';

    const batches = await listTtsBatchesForApi({ provider, limit, includeClips });
    return NextResponse.json({
      success: true,
      tenant_id: user.tenantId,
      count: batches.length,
      batches
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status || 500 }
    );
  }
});

export const POST = withTenantContext(async (req, _ctx, user) => {
  try {
    const body = await req.json();
    const result = await synthesizeTtsBatch({
      tenantId: user.tenantId,
      sourceType: body.source_type || 'mcp_agent',
      sourceRefId: body.source_ref_id || null,
      provider: body.provider || body.provider_active || 'elevenlabs',
      language: body.language || body.target_language || 'id-ID',
      voicePersona: body.voice_persona,
      custom_voice_id: body.custom_voice_id || body.elevenlabs_custom_voice_id,
      model: body.model || body.elevenlabs_model || body.tts_model_quality,
      speed: body.speed,
      volume: body.volume,
      stability: body.stability ?? body.elevenlabs_stability,
      similarityBoost: body.similarity_boost ?? body.elevenlabs_similarity_boost,
      gemini8s: body.gemini_8s,
      clips: body.clips,
      includeWordTimings: Boolean(body.include_word_timings),
      includeAudioBase64: Boolean(body.include_audio_base64)
    });

    return NextResponse.json(
      {
        success: true,
        tenant_id: user.tenantId,
        batch_id: result.batch.id,
        batch: result.batch,
        clips: result.clips
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status || 500 }
    );
  }
});
