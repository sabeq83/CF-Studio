import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { retryPillarCampaign } from '@/lib/pillar-retry-helper';

export const POST = withTenantContext(async (request, { params }, user) => {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const tenantId = user?.tenantId || user?.tenant_id || getActiveTenantId();

    const mode = body.mode === 'restart_all' ? 'restart_all' : 'smart_resume';
    const force = Boolean(body.force);
    const stage = typeof body.stage === 'string' && body.stage.trim() ? body.stage.trim() : null;
    const itemId = body.item_id ?? null;

    const result = await retryPillarCampaign({
      campaignId: id,
      tenantId,
      itemId,
      mode,
      force,
      stage
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          success: false,
          ...(result.code ? { code: result.code } : {}),
          error: result.error
        },
        { status: result.statusCode || 409 }
      );
    }

    return NextResponse.json({
      success: true,
      campaign_id: result.campaign_id,
      pipeline_type: result.pipeline_type,
      item_id: result.item_id,
      resumed_stage: result.resumed_stage,
      mode: result.mode,
      forced: result.forced,
      affected: result.affected,
      message: result.message
    });
  } catch (error) {
    console.error('[API /pillar-campaigns/[id]/retry] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
});
