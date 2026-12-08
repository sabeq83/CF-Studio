import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { regenerateTtsBatchClip, synthesizeTtsBatch } from '@/lib/tts-studio-service';

export const dynamic = 'force-dynamic';

export const POST = withTenantContext(async (req, _ctx, user) => {
  try {
    const body = await req.json();

    // ===== PATH A: Single Clip Regeneration =====
    if (body.batch_id && body.regenerate_clip_index !== undefined) {
      try {
        const result = await regenerateTtsBatchClip({
          batchId: body.batch_id,
          clipIndex: Number(body.regenerate_clip_index),
          text: Array.isArray(body.clips) ? body.clips[0] : body.text,
          provider: body.provider_active,
          language: body.language || body.target_language,
          voicePersona: body.voice_persona,
          custom_voice_id: body.custom_voice_id || body.elevenlabs_custom_voice_id,
          model: body.tts_model_quality || body.elevenlabs_model,
          speed: body.speed,
          volume: body.volume,
          stability: body.elevenlabs_stability,
          similarityBoost: body.elevenlabs_similarity_boost,
          gemini8s: body.gemini_8s
        });
        return NextResponse.json({ success: true, clip: result.clip });
      } catch (err) {
        return NextResponse.json(
          { success: false, error: err.message },
          { status: err.status || 500 }
        );
      }
    }

    // ===== PATH B: Standard Batch Synthesis =====
    const result = await synthesizeTtsBatch({
      tenantId: user.tenantId,
      sourceType: body.source_type || 'manual',
      sourceRefId: body.source_ref_id || null,
      provider: body.provider_active || 'gemini',
      language: body.language || body.target_language || 'id-ID',
      voicePersona: body.voice_persona,
      custom_voice_id: body.custom_voice_id || body.elevenlabs_custom_voice_id,
      model: body.tts_model_quality || body.elevenlabs_model,
      speed: body.speed,
      volume: body.volume,
      stability: body.elevenlabs_stability,
      similarityBoost: body.elevenlabs_similarity_boost,
      gemini8s: body.gemini_8s,
      clips: body.clips
    });

    return NextResponse.json({
      success: true,
      batchId: result.batch.id,
      clips: result.clips
    });
  } catch (error) {
    console.error('Error handling TTS Studio POST:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status || 500 }
    );
  }
});
