import { authenticateOperator, assertTenantScope } from '../../../../../../lib/operator-auth.js';
import { listRemotionTemplates } from '../../../../../../lib/remotion-guard.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const identity = await authenticateOperator(request, 'content:read');
    const tenantId = assertTenantScope(identity, new URL(request.url).searchParams.get('tenant_id'));
    const catalog = listRemotionTemplates();
    return Response.json(
      { success: true, tenant_id: tenantId, ...catalog },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return Response.json(
      {
        success: false,
        code: error.code || 'REMOTION_TEMPLATES_READ_FAILED',
        error: error.message || 'Gagal membaca daftar template Remotion.'
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
