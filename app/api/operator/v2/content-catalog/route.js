import { authenticateOperator, OperatorAuthError, runAsOperatorTenant, assertAllowedBrand } from '../../../../../lib/operator-auth.js';
import { getAllBrandProfiles } from '../../../../../lib/db.js';
import { listProductCatalog } from '../../../../../lib/product-catalog-service.js';
import { listOperatorPresets } from '../../../../../lib/operator-presets.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const identity = await authenticateOperator(request, null);
    if (!identity.isMaster && !identity.scopes.includes('automation:read') && !identity.scopes.includes('content:read')) {
      throw new OperatorAuthError('Scope operator tidak mencukupi.', 'OPERATOR_SCOPE_FORBIDDEN', 403);
    }
    const query = new URL(request.url).searchParams;

    const brandFilter = String(query.get('brand') || '').trim().toLowerCase();
    const productFilter = String(query.get('product') || query.get('search') || '').trim().toLowerCase();
    const presetFilter = String(query.get('preset') || '').trim().toLowerCase();
    const productTypeFilter = String(query.get('product_type') || 'all').trim();
    const campaignKind = String(query.get('campaign_kind') || 'product_campaign').trim();
    const limit = Math.min(50, Math.max(1, Number(query.get('limit') || 20)));

    const result = await runAsOperatorTenant(identity, async () => {
      const { ensureTenantPresetsHydrated } = await import('../../../../../lib/content-run-service.js');
      await ensureTenantPresetsHydrated(identity.tenantId);

      const [allBrands, allCatalog] = await Promise.all([
        getAllBrandProfiles(),
        listProductCatalog({ search: productFilter, productType: productTypeFilter, limit })
      ]);

      const restrictedBrands = !identity.isMaster && Array.isArray(identity.allowedBrandIds)
        ? new Set(identity.allowedBrandIds)
        : null;

      let mappedBrands = allBrands.map(item => ({
        id: item.id,
        name: item.brand_name || item.name || '',
        slug: (item.brand_name || item.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
      }));

      if (brandFilter && restrictedBrands) {
        const matchedAny = mappedBrands.find(b =>
          b.id.toLowerCase() === brandFilter ||
          b.name.toLowerCase().includes(brandFilter) ||
          b.slug.toLowerCase().includes(brandFilter)
        );
        if (matchedAny && !restrictedBrands.has(matchedAny.id)) {
          assertAllowedBrand(identity, matchedAny.id);
        }
      }

      let filteredBrands = restrictedBrands
        ? mappedBrands.filter(b => restrictedBrands.has(b.id))
        : mappedBrands;

      if (brandFilter) {
        filteredBrands = filteredBrands.filter(b =>
          b.id.toLowerCase() === brandFilter ||
          b.name.toLowerCase().includes(brandFilter) ||
          b.slug.toLowerCase().includes(brandFilter)
        );
      }

      const catalogItems = restrictedBrands
        ? allCatalog.data.filter(item => {
            const links = Array.isArray(item.brand_links) ? item.brand_links : [];
            const realBrandLinks = links.filter(l => l.brand_profile_id && l.brand_profile_id !== 'global');
            if (realBrandLinks.length === 0) return true;
            return realBrandLinks.some(l => restrictedBrands.has(l.brand_profile_id));
          })
        : allCatalog.data;

      let filteredProducts = catalogItems.map(item => ({
        id: item.id,
        name: item.product_name || item.name || '',
        product_type: item.product_type || 'physical_affiliate',
        target_audience: item.target_audience || null
      }));

      if (productFilter) {
        filteredProducts = filteredProducts.filter(p =>
          p.id.toLowerCase() === productFilter ||
          p.name.toLowerCase().includes(productFilter)
        );
      }

      let filteredPresets = listOperatorPresets().map(item => {
        const isCompatible = !campaignKind || (item.campaign_kinds && item.campaign_kinds.includes(campaignKind));
        return {
          key: item.key,
          label: item.label,
          campaign_kinds: item.campaign_kinds || [],
          compatible: Boolean(isCompatible)
        };
      });

      if (presetFilter) {
        filteredPresets = filteredPresets.filter(p =>
          p.key.toLowerCase() === presetFilter ||
          p.label.toLowerCase().includes(presetFilter)
        );
      }

      // Mark exact matches
      filteredBrands = filteredBrands.map(b => ({
        ...b,
        exact_match: brandFilter ? (b.id.toLowerCase() === brandFilter || b.name.toLowerCase() === brandFilter) : false
      }));

      filteredProducts = filteredProducts.map(p => ({
        ...p,
        exact_match: productFilter ? (p.id.toLowerCase() === productFilter || p.name.toLowerCase() === productFilter) : false
      }));

      filteredPresets = filteredPresets.map(p => ({
        ...p,
        exact_match: presetFilter ? (p.key.toLowerCase() === presetFilter || p.label.toLowerCase() === presetFilter) : false
      }));

      return {
        brands: filteredBrands.slice(0, limit),
        products: filteredProducts.slice(0, limit),
        presets: filteredPresets.slice(0, limit)
      };
    });

    return Response.json(
      { success: true, ...result },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[Operator Content Catalog Error]:', error);
    return Response.json(
      {
        success: false,
        code: error.code || 'CATALOG_FETCH_FAILED',
        error: error.status && error.status < 500 ? error.message : 'Gagal membaca katalog automation.'
      },
      { status: error.status || 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
