import {
  authenticateOperator,
  assertTenantScope,
  assertAllowedBrand,
  runAsOperatorTenant
} from '../../../../../lib/operator-auth.js';
import { listAdCreativePacks } from '../../../../../lib/ad-pack-service.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const identity = await authenticateOperator(request, 'content:read');
    const qs = new URL(request.url).searchParams;
    const tenantId = assertTenantScope(identity, qs.get('tenant_id'));
    const brandId = String(qs.get('brand_id') || '').trim() || null;
    const productId = String(qs.get('product_id') || '').trim() || null;
    const limit = parseInt(qs.get('limit') || '30', 10);
    const offset = parseInt(qs.get('offset') || '0', 10);

    if (brandId && brandId !== 'all') {
      assertAllowedBrand(identity, brandId);
    }

    const result = await runAsOperatorTenant({ ...identity, tenantId }, () =>
      listAdCreativePacks(tenantId, {
        brandId,
        productId,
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
        code: error.code || 'AD_PACK_LIST_FAILED',
        error: error.message || 'Gagal membaca daftar Ad Creative Packs.'
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
