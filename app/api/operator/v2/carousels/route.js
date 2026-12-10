import {
  authenticateOperator,
  assertTenantScope,
  assertAllowedBrand,
  runAsOperatorTenant
} from '../../../../../lib/operator-auth.js';
import { listCarouselProjects } from '../../../../../lib/carousel-repository.js';
import { createAndRenderCarousel } from '../../../../../lib/carousel-render-service.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const identity = await authenticateOperator(request, 'content:read');
    const qs = new URL(request.url).searchParams;
    const tenantId = assertTenantScope(identity, qs.get('tenant_id'));
    const brandId = String(qs.get('brand_id') || '').trim() || null;
    const approvalStatus = String(qs.get('approval_status') || '').trim() || null;
    const limit = parseInt(qs.get('limit') || '30', 10);
    const offset = parseInt(qs.get('offset') || '0', 10);

    if (brandId && brandId !== 'all') {
      assertAllowedBrand(identity, brandId);
    }

    const result = await runAsOperatorTenant({ ...identity, tenantId }, () =>
      listCarouselProjects(tenantId, {
        brandId,
        approvalStatus,
        allowedBrandIds: !identity.isMaster ? identity.allowedBrandIds : null,
        limit,
        offset
      })
    );

    return Response.json(
      { success: true, tenant_id: tenantId, total: result.total, items: result.items },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return Response.json(
      {
        success: false,
        code: error.code || 'CAROUSEL_LIST_FAILED',
        error: error.message || 'Gagal memuat daftar carousel.'
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function POST(request) {
  try {
    const identity = await authenticateOperator(request, 'content:create');
    const body = await request.json();
    const tenantId = assertTenantScope(identity, body?.tenant_id);
    assertAllowedBrand(identity, body?.brand_id, { requireBrandWhenRestricted: true });

    const result = await runAsOperatorTenant({ ...identity, tenantId }, () =>
      createAndRenderCarousel({
        tenantId,
        brandId: body.brand_id,
        carouselIdentityId: body.carousel_identity_id || body.identity_key || null,
        layoutTemplateKey: body.layout_template_key || null,
        title: body.title,
        slides: body.slides,
        captions: body.captions || {},
        createdBy: identity.actor || identity.name || 'operator'
      })
    );

    return Response.json(
      { success: true, ...result },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return Response.json(
      {
        success: false,
        code: error.code || 'CAROUSEL_CREATE_FAILED',
        error: error.message || 'Gagal merender dan menyimpan carousel.',
        ...(error.issues ? { issues: error.issues } : {}),
        ...(error.overflow_slides ? { overflow_slides: error.overflow_slides, slide_statuses: error.slide_statuses } : {})
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
