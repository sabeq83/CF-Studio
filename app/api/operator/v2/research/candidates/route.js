import { runOperatorResearchRoute } from '../../../../../../lib/research-operator-route.js';
import { listOperatorResearchCandidates } from '../../../../../../lib/research-operator-service.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  return runOperatorResearchRoute(request, 'product_research:read', async (identity) => {
    const sp = new URL(request.url).searchParams;
    return await listOperatorResearchCandidates({
      identity,
      batchId: sp.get('batch_id') || '',
      keyword: sp.get('keyword') || '',
      onlyValid: sp.get('only_valid') === 'true',
      limit: Number(sp.get('limit') || 50)
    });
  });
}
