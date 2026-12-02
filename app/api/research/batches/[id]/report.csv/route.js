import { withProductResearchAccess } from '../../../../../../lib/auth.js';
import { getActiveTenantId } from '../../../../../../lib/tenant-context.js';
import { generateResearchBatchReportCsv } from '../../../../../../lib/research-batch-service.js';

export const dynamic = 'force-dynamic';

export const GET = withProductResearchAccess(async (request, { params }) => {
  try {
    const { id } = await params;
    const tenantId = getActiveTenantId();
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get('scope') || '';

    const result = await generateResearchBatchReportCsv({
      batchId: id,
      tenantId,
      scope
    });

    const safeBatchId = String(id || 'batch').replace(/[^A-Za-z0-9._-]/g, '_');
    return new Response(result.csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="laporan-riset-${safeBatchId}.csv"`,
        'Cache-Control': 'no-store'
      }
    });
  } catch (err) {
    return Response.json(
      { success: false, code: err.code || 'REPORT_CSV_FAILED', error: err.message },
      { status: err.status || 500 }
    );
  }
});
