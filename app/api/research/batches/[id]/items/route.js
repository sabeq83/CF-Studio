import { verifyBatchToken, ingestResearchItem } from '../../../../../../lib/research-batch-service.js';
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
    const body = await request.json();
    const item = await ingestResearchItem({ batch, payload: body });
    return jsonWithResearchCors(request, { success: true, item });
  } catch (err) {
    return jsonWithResearchCors(
      request,
      { success: false, code: err.code || 'INGEST_ITEM_FAILED', error: err.message },
      { status: err.status || 500 }
    );
  }
}
