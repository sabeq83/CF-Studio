import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getTtsBatchWithClips } from '@/lib/db';
import { getMimeTypeForExt, resolveTtsClipFilePath } from '@/lib/tts-studio-service';

export const dynamic = 'force-dynamic';

export const GET = withTenantContext(async (_req, { params }) => {
  try {
    const { batchId, clipIndex } = await params;
    const idx = Number(clipIndex);
    if (!batchId || !Number.isInteger(idx) || idx < 0) {
      return NextResponse.json({ success: false, error: 'Parameter batchId/clipIndex tidak valid.' }, { status: 400 });
    }

    const batch = await getTtsBatchWithClips(batchId);
    if (!batch) {
      return NextResponse.json({ success: false, error: `Batch TTS '${batchId}' tidak ditemukan.` }, { status: 404 });
    }

    const clip = (batch.clips || []).find(c => Number(c.clip_index) === idx);
    if (!clip || !clip.audio_path) {
      return NextResponse.json({ success: false, error: `Klip ${idx} pada batch '${batchId}' tidak ditemukan.` }, { status: 404 });
    }

    const absPath = resolveTtsClipFilePath(clip.audio_path);
    if (!absPath || !fs.existsSync(absPath)) {
      return NextResponse.json({ success: false, error: 'File audio klip tidak ditemukan di disk server.' }, { status: 404 });
    }

    const ext = path.extname(absPath).replace('.', '').toLowerCase() || 'mp3';
    const buffer = fs.readFileSync(absPath);

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': getMimeTypeForExt(ext),
        'Content-Length': String(buffer.length),
        'Content-Disposition': `inline; filename="tts_${batchId}_clip_${idx}.${ext}"`,
        'Cache-Control': 'private, max-age=3600'
      }
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status || 500 }
    );
  }
});
