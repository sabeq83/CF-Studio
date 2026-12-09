import { runOperatorResearchRoute } from '../../../../../../lib/research-operator-route.js';
import { getOperatorResearchStatus } from '../../../../../../lib/research-operator-service.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  return runOperatorResearchRoute(request, 'product_research:read', async (identity) => {
    const sp = new URL(request.url).searchParams;
    return await getOperatorResearchStatus({
      identity,
      batchId: sp.get('batch_id') || '',
      jobId: sp.get('job_id') || ''
    });
  });
}
