import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { withTenantContext } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { executePillarItemTrigger, PILLAR_TRIGGER_STEPS } from '@/lib/pillar-retry-helper';

export const POST = withTenantContext(async (request, { params }, user) => {
  try {
    const { itemId } = await params;
    const { step } = await request.json(); // 'generate', 'start_frames', 'tts', 'tts_remux', 'visuals', 'ffmpeg', 'social'

    if (!PILLAR_TRIGGER_STEPS.has(step)) {
      return NextResponse.json({ success: false, error: 'Step tidak valid' }, { status: 400 });
    }

    const db = getDb();
    const tenantId = user?.tenantId || user?.tenant_id || getActiveTenantId();
    const item = await db.prepare(`
      SELECT i.*
      FROM pillar_campaign_items i
      JOIN pillar_campaigns c ON i.campaign_id = c.id
      WHERE i.id = ? AND c.tenant_id = ?
    `).get(itemId, tenantId);
    if (!item) {
      return NextResponse.json({ success: false, error: 'Item tidak ditemukan' }, { status: 404 });
    }

    const result = await executePillarItemTrigger({ item, step });
    if (!result.ok) {
      return NextResponse.json({ success: false, error: result.error }, { status: result.statusCode || 409 });
    }

    return NextResponse.json({
      success: true,
      message: result.message
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
});
