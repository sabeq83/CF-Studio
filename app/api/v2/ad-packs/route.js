import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { assertAllowedBrand } from '@/lib/operator-auth';
import { exportAdPack, listAdCreativePacks } from '@/lib/ad-pack-service';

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

    if (user?.isOperator && brandId && brandId !== 'all') {
      assertAllowedBrand(user, brandId);
    }

    const result = await listAdCreativePacks(tenantId, {
      brandId,
      productId,
      allowedBrandIds: resolveAllowedBrandIds(user),
      limit: parseInt(qs.get('limit') || '30', 10),
      offset: parseInt(qs.get('offset') || '0', 10)
    });
    return NextResponse.json({ success: true, total: result.total, items: result.items });
  } catch (error) {
    return NextResponse.json(
      { success: false, code: error.code || 'AD_PACK_LIST_FAILED', error: error.message },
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

    const result = await exportAdPack({
      tenantId,
      brandId: body.brand_id,
      productId: body.product_id || null,
      packName: body.pack_name,
      angleTag: body.angle_tag || null,
      itemIds: body.item_ids || body.items || [],
      staticIds: body.static_ids || [],
      carouselIds: body.carousel_ids || [],
      remotionIds: body.remotion_ids || [],
      createdBy: user?.username || user?.id || 'web_user'
    });
    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        code: error.code || 'AD_PACK_EXPORT_FAILED',
        error: error.message,
        ...(error.reconnectUrl ? { reconnect_url: error.reconnectUrl } : {})
      },
      { status: error.status || 500 }
    );
  }
});
