import {
  authenticateOperator,
  assertTenantScope,
  assertAllowedBrand,
  runAsOperatorTenant
} from '../../../../../../lib/operator-auth.js';
import {
  listCarouselIdentities,
  upsertCarouselIdentity
} from '../../../../../../lib/carousel-repository.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const identity = await authenticateOperator(request, 'content:read');
    const qs = new URL(request.url).searchParams;
    const tenantId = assertTenantScope(identity, qs.get('tenant_id'));
    const brandId = String(qs.get('brand_id') || '').trim() || null;
    const includeArchived = qs.get('include_archived') === 'true';

    if (brandId) {
      assertAllowedBrand(identity, brandId);
    }

    const identities = await runAsOperatorTenant({ ...identity, tenantId }, () =>
      listCarouselIdentities(tenantId, {
        brandId,
        allowedBrandIds: !identity.isMaster ? identity.allowedBrandIds : null,
        includeArchived
      })
    );

    return Response.json(
      { success: true, tenant_id: tenantId, identities },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return Response.json(
      {
        success: false,
        code: error.code || 'CAROUSEL_IDENTITIES_LIST_FAILED',
        error: error.message || 'Gagal memuat carousel identities.'
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function POST(request) {
  try {
    const identity = await authenticateOperator(request, 'automation:write');
    const body = await request.json();
    const tenantId = assertTenantScope(identity, body?.tenant_id);
    assertAllowedBrand(identity, body?.brand_id, { requireBrandWhenRestricted: true });

    const saved = await runAsOperatorTenant({ ...identity, tenantId }, () =>
      upsertCarouselIdentity(tenantId, body, { actor: identity.actor || identity.name || 'operator' })
    );

    return Response.json(
      { success: true, identity: saved },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return Response.json(
      {
        success: false,
        code: error.code || 'CAROUSEL_IDENTITY_UPSERT_FAILED',
        error: error.message || 'Gagal menyimpan carousel identity.',
        ...(error.wcag_audit ? { wcag_audit: error.wcag_audit } : {})
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
