import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { assertAllowedBrand } from '@/lib/operator-auth';
import { listStaticProjects } from '@/lib/static-repository';
import { createAndRenderStaticImage } from '@/lib/static-render-service';
import { listStaticTemplates } from '@/lib/static-templates/index';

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
    const productId = String(qs.get('product_id') || '').trim() || null;
    const approvalStatus = String(qs.get('approval_status') || '').trim() || null;
    const purpose = String(qs.get('purpose') || '').trim() || null;
    const limit = parseInt(qs.get('limit') || '30', 10);
    const offset = parseInt(qs.get('offset') || '0', 10);

    if (user?.isOperator && brandId && brandId !== 'all') {
      assertAllowedBrand(user, brandId);
    }

    const result = await listStaticProjects(tenantId, {
      brandId,
      productId,
      approvalStatus,
      purpose,
      allowedBrandIds: resolveAllowedBrandIds(user),
      limit,
      offset
    });
    const catalog = listStaticTemplates();
    return NextResponse.json({
      success: true,
      total: result.total,
      items: result.items,
      templates: catalog.templates,
      aspect_ratios: catalog.aspect_ratios
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, code: error.code || 'STATIC_LIST_FAILED', error: error.message },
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

    const result = await createAndRenderStaticImage({
      tenantId,
      brandId: body.brand_id,
      productId: body.product_id || null,
      carouselIdentityId: body.carousel_identity_id || body.identity_key || null,
      layoutTemplateKey: body.layout_template_key || null,
      aspectRatio: body.aspect_ratio || '4:5',
      angleTag: body.angle_tag || null,
      purpose: body.purpose || 'paid_ad',
      title: body.title,
      payload: body.payload && typeof body.payload === 'object' ? body.payload : {},
      caption: body.caption || '',
      noPriceInAds: body.no_price_in_ads,
      createdBy: user?.username || user?.id || 'web_user'
    });
    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        code: error.code || 'STATIC_CREATE_FAILED',
        error: error.message,
        ...(error.issues ? { issues: error.issues } : {}),
        ...(error.status_title ? { status_title: error.status_title } : {})
      },
      { status: error.status || 500 }
    );
  }
});
