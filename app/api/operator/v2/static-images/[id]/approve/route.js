import {
  authenticateOperator,
  assertTenantScope,
  assertAllowedBrand,
  runAsOperatorTenant
} from '../../../../../../../lib/operator-auth.js';
import {
  getStaticProjectById,
  approveOrRejectStaticProject
} from '../../../../../../../lib/static-repository.js';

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
      getStaticProjectById(tenantId, projectId)
    );
    if (!existing) {
      return Response.json(
        { success: false, code: 'STATIC_NOT_FOUND', error: `Gambar statis "${projectId}" tidak ditemukan.` },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    assertAllowedBrand(identity, existing.brand_id);

    const updated = await runAsOperatorTenant({ ...identity, tenantId }, () =>
      approveOrRejectStaticProject(tenantId, existing.id, {
        action: body?.action,
        actor: identity.actor || identity.name || 'operator',
        reason: body?.reason || ''
      })
    );

    return Response.json(
      { success: true, static_image: updated },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return Response.json(
      {
        success: false,
        code: error.code || 'STATIC_APPROVAL_FAILED',
        error: error.message || 'Gagal memproses approval gambar statis.'
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
