import { runOperatorResearchRoute, readOperatorJsonBody } from '../../../../../../lib/research-operator-route.js';
import { promoteOperatorResearchCandidates } from '../../../../../../lib/research-operator-service.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  return runOperatorResearchRoute(request, 'product_research:mcp_promote', async (identity) => {
    const body = await readOperatorJsonBody(request);
    return await promoteOperatorResearchCandidates({ identity, body });
  });
}
