import { NextResponse } from 'next/server';
import { withProductResearchAccess } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { updateResearchItemInline } from '@/lib/research-batch-service';

export const dynamic = 'force-dynamic';

export const PATCH = withProductResearchAccess(async (request, { params }) => {
  try {
    const { id, itemId } = await params;
    const tenantId = getActiveTenantId();
    const body = await request.json();
    const item = await updateResearchItemInline({
      batchId: id,
      itemId,
      tenantId,
      updates: body
    });
    return NextResponse.json({ success: true, item });
  } catch (err) {
    return NextResponse.json(
      { success: false, code: err.code || 'UPDATE_ITEM_FAILED', error: err.message },
      { status: err.status || 500 }
    );
  }
});
