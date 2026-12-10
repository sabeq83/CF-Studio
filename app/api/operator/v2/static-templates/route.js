import { authenticateOperator, assertTenantScope } from '../../../../../lib/operator-auth.js';
import { listStaticTemplates } from '../../../../../lib/static-templates/index.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const identity = await authenticateOperator(request, 'content:read');
    const tenantId = assertTenantScope(identity, new URL(request.url).searchParams.get('tenant_id'));
    const catalog = listStaticTemplates();
    return Response.json(
      { success: true, tenant_id: tenantId, ...catalog },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return Response.json(
      {
        success: false,
        code: error.code || 'STATIC_TEMPLATES_READ_FAILED',
        error: error.message || 'Gagal membaca daftar template gambar statis.'
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
