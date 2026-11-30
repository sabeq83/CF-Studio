import { NextResponse } from 'next/server';
import { withProductResearchAccess } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { getResearchBatchDetail } from '@/lib/research-batch-service';

export const dynamic = 'force-dynamic';

export const GET = withProductResearchAccess(async (_request, { params }) => {
  try {
    const { id } = await params;
    const tenantId = getActiveTenantId();
    const detail = await getResearchBatchDetail({ batchId: id, tenantId, pollStudio: true });
    return NextResponse.json({ success: true, ...detail });
  } catch (err) {
    return NextResponse.json(
      { success: false, code: err.code || 'GET_BATCH_FAILED', error: err.message },
      { status: err.status || 500 }
    );
  }
});
