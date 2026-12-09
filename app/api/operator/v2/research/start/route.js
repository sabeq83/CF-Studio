import { runOperatorResearchRoute, readOperatorJsonBody } from '../../../../../../lib/research-operator-route.js';
import { startOperatorProductResearch } from '../../../../../../lib/research-operator-service.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  return runOperatorResearchRoute(request, 'product_research:run', async (identity) => {
    const body = await readOperatorJsonBody(request);
    return await startOperatorProductResearch({ identity, body });
  });
}
