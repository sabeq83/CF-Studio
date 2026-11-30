import { verifyBatchToken, completeBatchScrape } from '../../../../../../lib/research-batch-service.js';
import { handleResearchCorsPreflight, jsonWithResearchCors } from '../../../../../../lib/research-cors.js';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request) {
  return handleResearchCorsPreflight(request);
}

export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const authHeader = request.headers.get('authorization');
    const batch = await verifyBatchToken(id, authHeader);
    const body = await request.json().catch(() => ({}));
    const result = await completeBatchScrape({ batch, payload: body });
    return jsonWithResearchCors(request, { success: true, ...result });
  } catch (err) {
    return jsonWithResearchCors(
      request,
      { success: false, code: err.code || 'SCRAPE_COMPLETE_FAILED', error: err.message },
      { status: err.status || 500 }
    );
  }
}
