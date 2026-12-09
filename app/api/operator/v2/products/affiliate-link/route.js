import { authenticateOperator, runAsOperatorTenant } from '../../../../../../lib/operator-auth.js';
import { readOperatorJsonBody } from '../../../../../../lib/research-operator-route.js';
import { setOperatorProductAffiliateLink } from '../../../../../../lib/operator-product-affiliate-service.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const identity = await authenticateOperator(request, ['product_research:link_affiliate', 'content:create']);
    const body = await readOperatorJsonBody(request);
    const result = await runAsOperatorTenant(identity, () =>
      setOperatorProductAffiliateLink({ identity, body })
    );
    return Response.json(result, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = error.status || 500;
    if (status >= 500) {
      console.error('[Operator Product Affiliate Link Error]:', error);
    }
    const code = error.code || 'AFFILIATE_LINK_FAILED';
    return Response.json(
      {
        success: false,
        code,
        error_code: code,
        error: status < 500 ? error.message : 'Gagal menyimpan link affiliate produk.',
        ...(error.brand_link !== undefined ? { brand_link: error.brand_link } : {})
      },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
