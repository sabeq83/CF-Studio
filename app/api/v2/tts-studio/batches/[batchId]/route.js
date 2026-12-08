import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getTtsBatchDetailForApi } from '@/lib/tts-studio-service';

export const dynamic = 'force-dynamic';

export const GET = withTenantContext(async (req, { params }, user) => {
  try {
    const { batchId } = await params;
    const url = new URL(req.url);
    const includeWordTimings = url.searchParams.get('include_word_timings') === 'true';
    const includeAudioBase64 = url.searchParams.get('include_audio_base64') === 'true';
    const clipIndexRaw = url.searchParams.get('clip_index');
    const clipIndex = clipIndexRaw !== null && clipIndexRaw !== '' ? Number(clipIndexRaw) : undefined;

    const detail = await getTtsBatchDetailForApi({
      batchId,
      includeWordTimings,
      clipIndex,
      includeAudioBase64
    });

    return NextResponse.json({
      success: true,
      tenant_id: user.tenantId,
      ...detail
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status || 500 }
    );
  }
});
