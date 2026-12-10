import {
  authenticateOperator,
  assertTenantScope,
  assertAllowedBrand,
  runAsOperatorTenant
} from '../../../../../lib/operator-auth.js';
import { listStaticProjects } from '../../../../../lib/static-repository.js';
import { createAndRenderStaticImage } from '../../../../../lib/static-render-service.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const identity = await authenticateOperator(request, 'content:read');
    const qs = new URL(request.url).searchParams;
    const tenantId = assertTenantScope(identity, qs.get('tenant_id'));
    const brandId = String(qs.get('brand_id') || '').trim() || null;
    const productId = String(qs.get('product_id') || '').trim() || null;
    const approvalStatus = String(qs.get('approval_status') || '').trim() || null;
    const purpose = String(qs.get('purpose') || '').trim() || null;
    const limit = parseInt(qs.get('limit') || '30', 10);
    const offset = parseInt(qs.get('offset') || '0', 10);

    if (brandId && brandId !== 'all') {
      assertAllowedBrand(identity, brandId);
    }

    const result = await runAsOperatorTenant({ ...identity, tenantId }, () =>
      listStaticProjects(tenantId, {
        brandId,
        productId,
        approvalStatus,
        purpose,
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
        code: error.code || 'STATIC_LIST_FAILED',
        error: error.message || 'Gagal memuat daftar gambar statis.'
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
      createAndRenderStaticImage({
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
        code: error.code || 'STATIC_CREATE_FAILED',
        error: error.message || 'Gagal merender dan menyimpan gambar statis.',
        ...(error.issues ? { issues: error.issues } : {}),
        ...(error.status_title ? { status_title: error.status_title } : {})
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
