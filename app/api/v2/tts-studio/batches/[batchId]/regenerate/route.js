import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { regenerateTtsBatchClip } from '@/lib/tts-studio-service';

export const dynamic = 'force-dynamic';

export const POST = withTenantContext(async (req, { params }, user) => {
  try {
    const { batchId } = await params;
    const body = await req.json();
    const result = await regenerateTtsBatchClip({
      batchId,
      clipIndex: Number(body.clip_index ?? body.regenerate_clip_index),
      text: body.text,
      provider: body.provider || body.provider_active,
      language: body.language || body.target_language,
      voicePersona: body.voice_persona,
      custom_voice_id: body.custom_voice_id || body.elevenlabs_custom_voice_id,
      model: body.model || body.elevenlabs_model || body.tts_model_quality,
      speed: body.speed,
      volume: body.volume,
      stability: body.stability ?? body.elevenlabs_stability,
      similarityBoost: body.similarity_boost ?? body.elevenlabs_similarity_boost,
      gemini8s: body.gemini_8s,
      includeWordTimings: Boolean(body.include_word_timings),
      includeAudioBase64: Boolean(body.include_audio_base64)
    });

    return NextResponse.json({
      success: true,
      tenant_id: user.tenantId,
      batch_id: result.batch_id,
      clip: result.clip
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status || 500 }
    );
  }
});
