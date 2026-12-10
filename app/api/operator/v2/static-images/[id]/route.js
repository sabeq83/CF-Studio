import {
  authenticateOperator,
  assertTenantScope,
  assertAllowedBrand,
  runAsOperatorTenant
} from '../../../../../../lib/operator-auth.js';
import { getStaticProjectById } from '../../../../../../lib/static-repository.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  try {
    const identity = await authenticateOperator(request, 'content:read');
    const qs = new URL(request.url).searchParams;
    const tenantId = assertTenantScope(identity, qs.get('tenant_id'));
    const params = await context?.params;
    const projectId = String(params?.id || '').trim();

    const project = await runAsOperatorTenant({ ...identity, tenantId }, () =>
      getStaticProjectById(tenantId, projectId)
    );
    if (!project) {
      return Response.json(
        { success: false, code: 'STATIC_NOT_FOUND', error: `Static project "${projectId}" tidak ditemukan.` },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    assertAllowedBrand(identity, project.brand_id);

    return Response.json(
      { success: true, tenant_id: tenantId, static_image: project },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return Response.json(
      {
        success: false,
        code: error.code || 'STATIC_GET_FAILED',
        error: error.message || 'Gagal membaca detail gambar statis.'
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
