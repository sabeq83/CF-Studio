import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { assertAllowedBrand } from '@/lib/operator-auth';
import { getCarouselProjectById, approveOrRejectCarouselProject } from '@/lib/carousel-repository';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withTenantContext(async (request, context, user) => {
  try {
    const tenantId = getActiveTenantId();
    const params = await context?.params;
    const projectId = String(params?.id || '').trim();
    const body = await request.json();

    const existing = await getCarouselProjectById(tenantId, projectId);
    if (!existing) {
      return NextResponse.json(
        { success: false, code: 'CAROUSEL_NOT_FOUND', error: `Carousel "${projectId}" tidak ditemukan.` },
        { status: 404 }
      );
    }

    if (user?.isOperator) {
      assertAllowedBrand(user, existing.brand_id);
    }

    const updated = await approveOrRejectCarouselProject(tenantId, existing.id, {
      action: body?.action,
      actor: user?.username || user?.id || 'web_user',
      reason: body?.reason || ''
    });

    return NextResponse.json({ success: true, carousel: updated });
  } catch (error) {
    return NextResponse.json(
      { success: false, code: error.code || 'CAROUSEL_APPROVAL_FAILED', error: error.message },
      { status: error.status || 500 }
    );
  }
});
