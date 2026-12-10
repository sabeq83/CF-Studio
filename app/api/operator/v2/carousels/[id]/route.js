import {
  authenticateOperator,
  assertTenantScope,
  assertAllowedBrand,
  runAsOperatorTenant
} from '../../../../../../lib/operator-auth.js';
import { getCarouselProjectById } from '../../../../../../lib/carousel-repository.js';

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
      getCarouselProjectById(tenantId, projectId)
    );
    if (!project) {
      return Response.json(
        { success: false, code: 'CAROUSEL_NOT_FOUND', error: `Carousel "${projectId}" tidak ditemukan.` },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    assertAllowedBrand(identity, project.brand_id);

    return Response.json(
      { success: true, carousel: project },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return Response.json(
      {
        success: false,
        code: error.code || 'CAROUSEL_DETAIL_FAILED',
        error: error.message || 'Gagal memuat detail carousel.'
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
