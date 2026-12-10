import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { assertAllowedBrand } from '@/lib/operator-auth';
import { listCarouselIdentities, upsertCarouselIdentity } from '@/lib/carousel-repository';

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
    const includeArchived = qs.get('include_archived') === 'true';

    if (user?.isOperator && brandId) {
      assertAllowedBrand(user, brandId);
    }

    const identities = await listCarouselIdentities(tenantId, {
      brandId,
      allowedBrandIds: resolveAllowedBrandIds(user),
      includeArchived
    });

    return NextResponse.json({ success: true, identities });
  } catch (error) {
    return NextResponse.json(
      { success: false, code: error.code || 'CAROUSEL_IDENTITIES_FAILED', error: error.message },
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
    } else if (user?.role !== 'admin' && user?.role !== 'superadmin') {
      const allowed = resolveAllowedBrandIds(user);
      if (Array.isArray(allowed) && !allowed.includes(String(body?.brand_id || '').trim())) {
        return NextResponse.json(
          { success: false, code: 'BRAND_FORBIDDEN', error: 'Anda tidak memiliki izin pada brand ini.' },
          { status: 403 }
        );
      }
    }

    const saved = await upsertCarouselIdentity(tenantId, body, {
      actor: user?.username || user?.id || 'web_user'
    });
    return NextResponse.json({ success: true, identity: saved });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        code: error.code || 'CAROUSEL_IDENTITY_UPSERT_FAILED',
        error: error.message,
        ...(error.wcag_audit ? { wcag_audit: error.wcag_audit } : {})
      },
      { status: error.status || 500 }
    );
  }
});
