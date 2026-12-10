import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { assertAllowedBrand } from '@/lib/operator-auth';
import { listCarouselProjects } from '@/lib/carousel-repository';
import { createAndRenderCarousel } from '@/lib/carousel-render-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function resolveAllowedBrandIds(user) {
  if (user?.isOperator) {
    return user.isMaster ? null : (Array.isArray(user.allowedBrandIds) ? user.allowedBrandIds : null);
  }
  if (user?.role === 'admin' || user?.role === 'superadmin') return null;
  return Array.isArray(user?.assignedBrandIds) ? user.assignedBrandIds : [];
}

export const GET = withTenantContext(async (request, _context, user) => {
  try {
    const tenantId = getActiveTenantId();
    const qs = new URL(request.url).searchParams;
    const brandId = String(qs.get('brand_id') || '').trim() || null;
    const approvalStatus = String(qs.get('approval_status') || '').trim() || null;
    const limit = parseInt(qs.get('limit') || '30', 10);
    const offset = parseInt(qs.get('offset') || '0', 10);

    if (user?.isOperator && brandId && brandId !== 'all') {
      assertAllowedBrand(user, brandId);
    }

    const result = await listCarouselProjects(tenantId, {
      brandId,
      approvalStatus,
      allowedBrandIds: resolveAllowedBrandIds(user),
      limit,
      offset
    });
    return NextResponse.json({ success: true, total: result.total, items: result.items });
  } catch (error) {
    return NextResponse.json(
      { success: false, code: error.code || 'CAROUSEL_LIST_FAILED', error: error.message },
      { status: error.status || 500 }
    );
  }
});

export const POST = withTenantContext(async (request, _context, user) => {
  try {
    const tenantId = getActiveTenantId();
    const body = await request.json();

    if (user?.isOperator) {
      assertAllowedBrand(user, body?.brand_id, { requireBrandWhenRestricted: true });
    }

    const result = await createAndRenderCarousel({
      tenantId,
      brandId: body.brand_id,
      carouselIdentityId: body.carousel_identity_id || body.identity_key || null,
      layoutTemplateKey: body.layout_template_key || null,
      title: body.title,
      slides: body.slides,
      captions: body.captions || {},
      createdBy: user?.username || user?.id || 'web_user'
    });
    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        code: error.code || 'CAROUSEL_CREATE_FAILED',
        error: error.message,
        ...(error.issues ? { issues: error.issues } : {}),
        ...(error.overflow_slides ? { overflow_slides: error.overflow_slides, slide_statuses: error.slide_statuses } : {})
      },
      { status: error.status || 500 }
    );
  }
});
