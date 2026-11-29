import { NextResponse } from 'next/server';
import { withProductResearchAccess } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { createResearchBatch, listResearchBatches } from '@/lib/research-batch-service';

export const dynamic = 'force-dynamic';

export const GET = withProductResearchAccess(async (request) => {
  try {
    const tenantId = getActiveTenantId();
    const { searchParams } = new URL(request.url);
    const limit = searchParams.get('limit') || 30;
    const batches = await listResearchBatches({ tenantId, limit });
    return NextResponse.json({ success: true, batches });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: err.status || 500 });
  }
});

export const POST = withProductResearchAccess(async (request, _ctx, user) => {
  try {
    const tenantId = getActiveTenantId();
    const body = await request.json();
    const result = await createResearchBatch({
      tenantId,
      brandId: body.brand_id ?? body.brandId ?? null,
      createdBy: user?.id || user?.username || null,
      inputMode: body.input_mode ?? body.inputMode ?? 'keywords',
      executionMode: body.execution_mode ?? body.executionMode ?? 'manual_review',
      marketplace: body.marketplace ?? 'auto',
      tag1: body.tag_1 ?? body.tag1 ?? '',
      name: body.name ?? '',
      config: body.config ?? {}
    });
    return NextResponse.json({
      success: true,
      batch: result.batch,
      batchToken: result.batchToken
    }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { success: false, code: err.code || 'CREATE_BATCH_FAILED', error: err.message },
      { status: err.status || 500 }
    );
  }
});
