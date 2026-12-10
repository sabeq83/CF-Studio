import {
  authenticateOperator,
  assertTenantScope,
  assertAllowedBrand,
  runAsOperatorTenant
} from '../../../../../../../lib/operator-auth.js';
import { getRemotionProjectById } from '../../../../../../../lib/remotion-repository.js';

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
      getRemotionProjectById(tenantId, projectId)
    );
    if (!project) {
      return Response.json(
        { success: false, code: 'REMOTION_NOT_FOUND', error: `Video Remotion "${projectId}" tidak ditemukan.` },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    assertAllowedBrand(identity, project.brand_id);

    return Response.json(
      {
        success: true,
        tenant_id: tenantId,
        remotion_id: project.id,
        render_status: project.render_status,
        render_progress_pct: project.render_progress_pct,
        render_error: project.render_error,
        output_urls: project.output_urls_json,
        contact_sheet_url: project.contact_sheet_url,
        content_flow_ids: project.content_flow_ids_json,
        approval_status: project.approval_status,
        remotion_project: project
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return Response.json(
      {
        success: false,
        code: error.code || 'REMOTION_STATUS_FAILED',
        error: error.message || 'Gagal membaca status render video Remotion.'
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
