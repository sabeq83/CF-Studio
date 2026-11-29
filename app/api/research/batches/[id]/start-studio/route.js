import { NextResponse } from 'next/server';
import { withProductResearchAccess } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { startStudioForBatch } from '@/lib/research-batch-service';

export const dynamic = 'force-dynamic';

export const POST = withProductResearchAccess(async (request, { params }) => {
  try {
    const { id } = await params;
    const tenantId = getActiveTenantId();
    const body = await request.json().catch(() => ({}));
    const itemIds = Array.isArray(body.item_ids) ? body.item_ids : (Array.isArray(body.itemIds) ? body.itemIds : null);
    const result = await startStudioForBatch({ batchId: id, tenantId, itemIds });
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { success: false, code: err.code || 'START_STUDIO_FAILED', error: err.message },
      { status: err.status || 500 }
    );
  }
});
