import { NextResponse } from 'next/server';
import { retryReCampaignItem } from '../../../../../../../lib/db';
import { withTenantContext } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';

export const POST = withTenantContext(async (req, { params }, user) => {
  try {
    const resolvedParams = await params;
    const itemId = resolvedParams.itemId;
    if (!itemId) {
      return NextResponse.json({ success: false, error: 'itemId is required' }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const tenantId = user?.tenantId || user?.tenant_id || getActiveTenantId();
    const result = await retryReCampaignItem(Number(itemId), {
      tenantId,
      force: Boolean(body?.force)
    });

    if (!result?.ok) {
      return NextResponse.json(
        { success: false, error: result?.error || 'Item not found' },
        { status: result?.statusCode || 404 }
      );
    }

    return NextResponse.json({
      success: true,
      item_id: result.itemId,
      campaign_id: result.campaignId,
      resumed_stage: result.resumedStage
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
});
