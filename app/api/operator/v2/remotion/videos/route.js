import {
  authenticateOperator,
  assertTenantScope,
  assertAllowedBrand,
  runAsOperatorTenant
} from '../../../../../../lib/operator-auth.js';
import { listRemotionProjects } from '../../../../../../lib/remotion-repository.js';
import { enqueueRemotionVideoJob } from '../../../../../../lib/remotion-worker.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const identity = await authenticateOperator(request, 'content:read');
    const qs = new URL(request.url).searchParams;
    const tenantId = assertTenantScope(identity, qs.get('tenant_id'));
    const brandId = String(qs.get('brand_id') || '').trim() || null;
    const productId = String(qs.get('product_id') || '').trim() || null;
    const renderStatus = String(qs.get('render_status') || '').trim() || null;
    const approvalStatus = String(qs.get('approval_status') || '').trim() || null;
    const limit = parseInt(qs.get('limit') || '30', 10);
    const offset = parseInt(qs.get('offset') || '0', 10);

    if (brandId && brandId !== 'all') {
      assertAllowedBrand(identity, brandId);
    }

    const result = await runAsOperatorTenant({ ...identity, tenantId }, () =>
      listRemotionProjects(tenantId, {
        brandId,
        productId,
        renderStatus,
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
        code: error.code || 'REMOTION_LIST_FAILED',
        error: error.message || 'Gagal memuat daftar proyek video Remotion.'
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
      enqueueRemotionVideoJob({
        tenantId,
        brandId: body.brand_id,
        productId: body.product_id || null,
        carouselIdentityId: body.carousel_identity_id || body.identity_key || null,
        compositionKey: body.composition_key || 'ExplainerModularV1',
        aspectRatios: body.aspect_ratios || ['9:16', '4:5'],
        angleTag: body.angle_tag || null,
        purpose: body.purpose || 'paid_ad',
        title: body.title,
        storyboard: body.storyboard && typeof body.storyboard === 'object' ? body.storyboard : {},
        voMode: body.vo_mode || 'draft',
        voConfig: body.vo_config && typeof body.vo_config === 'object' ? body.vo_config : {},
        noPriceInAds: body.no_price_in_ads,
        createdBy: identity.actor || identity.name || 'operator'
      })
    );

    return Response.json(
      { success: true, ...result },
      { status: 202, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return Response.json(
      {
        success: false,
        code: error.code || 'REMOTION_CREATE_FAILED',
        error: error.message || 'Gagal mengantrekan render video Remotion.',
        ...(error.issues ? { issues: error.issues } : {})
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
