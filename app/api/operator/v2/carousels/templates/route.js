import { authenticateOperator, assertTenantScope } from '../../../../../../lib/operator-auth.js';
import { listCarouselTemplates } from '../../../../../../lib/carousel-templates/index.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const identity = await authenticateOperator(request, 'content:read');
    const queryTenant = new URL(request.url).searchParams.get('tenant_id');
    assertTenantScope(identity, queryTenant);

    const templates = listCarouselTemplates();
    return Response.json(
      { success: true, templates },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return Response.json(
      {
        success: false,
        code: error.code || 'CAROUSEL_TEMPLATES_FAILED',
        error: error.message || 'Gagal memuat daftar carousel templates.'
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
