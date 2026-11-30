import { NextResponse } from 'next/server';
import fs from 'fs';
import { withProductResearchAccess } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { detectImageMime, TRANSPARENT_1X1_GIF_BUFFER } from '@/lib/product-image-storage';
import { resolveResearchBatchImageAbsolutePath } from '@/lib/research-image-service';

export const dynamic = 'force-dynamic';

export const GET = withProductResearchAccess(async (request) => {
  try {
    const tenantId = getActiveTenantId();
    const { searchParams } = new URL(request.url);
    const relativePath = searchParams.get('path');

    const resolved = resolveResearchBatchImageAbsolutePath({ relativePath, tenantId });
    if (!resolved) {
      return NextResponse.json({ success: false, error: 'Path gambar riset tidak valid.' }, { status: 403 });
    }
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      return new NextResponse(TRANSPARENT_1X1_GIF_BUFFER, {
        headers: {
          'Content-Type': 'image/gif',
          'Cache-Control': 'no-cache',
          'X-Image-Missing': 'true'
        }
      });
    }

    const buffer = await fs.promises.readFile(resolved);
    const contentType = detectImageMime(buffer) || 'image/jpeg';
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=3600'
      }
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: err.status || 500 });
  }
});
