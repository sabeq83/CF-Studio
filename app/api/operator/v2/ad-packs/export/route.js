import {
  authenticateOperator,
  assertTenantScope,
  assertAllowedBrand,
  runAsOperatorTenant
} from '../../../../../../lib/operator-auth.js';
import { exportAdPack } from '../../../../../../lib/ad-pack-service.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const identity = await authenticateOperator(request, 'automation:write');
    const body = await request.json();
    const tenantId = assertTenantScope(identity, body?.tenant_id);
    assertAllowedBrand(identity, body?.brand_id, { requireBrandWhenRestricted: true });

    const result = await runAsOperatorTenant({ ...identity, tenantId }, () =>
      exportAdPack({
        tenantId,
        brandId: body.brand_id,
        productId: body.product_id || null,
        packName: body.pack_name,
        angleTag: body.angle_tag || null,
        itemIds: body.item_ids || body.items || [],
        staticIds: body.static_ids || [],
        carouselIds: body.carousel_ids || [],
        remotionIds: body.remotion_ids || [],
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
        code: error.code || 'AD_PACK_EXPORT_FAILED',
        error: error.message || 'Gagal mengekspor Ad Creative Pack ke Google Drive.',
        ...(error.reconnectUrl ? { reconnect_url: error.reconnectUrl } : {})
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
