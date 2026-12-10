import {
  authenticateOperator,
  assertTenantScope,
  assertAllowedBrand,
  runAsOperatorTenant
} from '../../../../../../../lib/operator-auth.js';
import {
  getCarouselProjectById,
  approveOrRejectCarouselProject
} from '../../../../../../../lib/carousel-repository.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request, context) {
  try {
    const identity = await authenticateOperator(request, 'content:approve');
    const body = await request.json();
    const tenantId = assertTenantScope(identity, body?.tenant_id);
    const params = await context?.params;
    const projectId = String(params?.id || '').trim();

    const existing = await runAsOperatorTenant({ ...identity, tenantId }, () =>
      getCarouselProjectById(tenantId, projectId)
    );
    if (!existing) {
      return Response.json(
        { success: false, code: 'CAROUSEL_NOT_FOUND', error: `Carousel "${projectId}" tidak ditemukan.` },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    assertAllowedBrand(identity, existing.brand_id);

    const updated = await runAsOperatorTenant({ ...identity, tenantId }, () =>
      approveOrRejectCarouselProject(tenantId, existing.id, {
        action: body?.action,
        actor: identity.actor || identity.name || 'operator',
        reason: body?.reason || ''
      })
    );

    return Response.json(
      { success: true, carousel: updated },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return Response.json(
      {
        success: false,
        code: error.code || 'CAROUSEL_APPROVAL_FAILED',
        error: error.message || 'Gagal memproses approval carousel.'
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
