import { withTenantContext, isTenantMenuDisabled } from '../../../../../lib/auth.js';
import { pgQuery } from '../../../../../lib/db-pg.js';
import {
  getTenantScopedBrands,
  getTenantMappedAccounts
} from '../../../../../lib/analytics-brand-mapper.js';

export const dynamic = 'force-dynamic';

function calcGrowth(curr, prev) {
  if (prev == null || prev === 0) {
    return curr > 0 ? 100 : 0;
  }
  return Number((((curr - prev) / prev) * 100).toFixed(1));
}

export const GET = withTenantContext(async (req, _context, user) => {
  try {
    if (isTenantMenuDisabled(user, 'content_flow')) {
      return Response.json(
        { success: false, error: 'Menu CF Performance dinonaktifkan untuk tenant ini.' },
        { status: 403 }
      );
    }

    const tenantId = user.tenantId;
    const { searchParams } = new URL(req.url);

    const rawBrandId = searchParams.get('brandId') || null;
    const brandId = rawBrandId && rawBrandId !== 'all' ? rawBrandId : null;
    const rawPlatform = searchParams.get('platform') || null;
    const platform = rawPlatform && rawPlatform !== 'all' ? rawPlatform.toLowerCase() : null;
    const accountId = searchParams.get('accountId') || null;
    const period = searchParams.get('period') || '7d';
    const periodDays = period === '30d' ? 30 : (period === '14d' ? 14 : 7);

    // 1. Ambil seluruh brand sesuai tenant & RBAC pengguna
    const brands = await getTenantScopedBrands(tenantId, user);

    if (brandId && !brands.some(b => b.id === brandId)) {
      return Response.json(
        { success: false, error: 'Brand tidak ditemukan pada tenant atau akses Anda.' },
        { status: 403 }
      );
    }

    // 2. Ambil akun publishing aktif yang terpetakan ke brand milik tenant
    const { mappedAccounts, unmappedAccounts } = await getTenantMappedAccounts({
      tenantId,
      brands,
      brandId,
      platform,
      accountId,
      onlyMapped: true
    });

    const brandListPayload = brands.map(b => ({ id: b.id, brandName: b.brand_name }));

    if (mappedAccounts.length === 0) {
      const targetBrands = brandId ? brands.filter(b => b.id === brandId) : brands;
      return Response.json({
        success: true,
        data: {
          tenantId,
          period,
          periodDays,
          brands: brandListPayload,
          unmappedAccountsCount: unmappedAccounts.length,
          summary: {
            totalAccounts: 0,
            views: 0,
            reach: 0,
            engagement: 0,
            netFollows: 0,
            viewsGrowth: 0,
            reachGrowth: 0,
            engagementGrowth: 0,
            netFollowsGrowth: 0
          },
          brandBreakdown: targetBrands.map(b => ({
            brandId: b.id,
            brandName: b.brand_name,
            accountCount: 0,
            views: 0,
            reach: 0,
            engagement: 0,
            netFollows: 0,
            platforms: []
          })),
          accounts: []
        }
      });
    }

    const accountIds = mappedAccounts.map(a => a.id);

    // 3. Agregat periode saat ini (WIB-aligned or CURRENT_DATE window)
    const currRes = await pgQuery(`
      SELECT publishing_account_id,
             COALESCE(SUM(views), 0)::bigint as total_views,
             COALESCE(SUM(reach), 0)::bigint as total_reach,
             COALESCE(SUM(engagement), 0)::bigint as total_engagement,
             COALESCE(SUM(video_views), 0)::bigint as total_video_views,
             COALESCE(SUM(profile_views), 0)::bigint as total_profile_views,
             COALESCE(SUM(new_follows), 0)::bigint as total_new_follows,
             COALESCE(SUM(unfollows), 0)::bigint as total_unfollows
      FROM account_metric_daily
      WHERE tenant_id = $1
        AND publishing_account_id = ANY($2::text[])
        AND metric_date >= CURRENT_DATE - ($3 || ' days')::interval
      GROUP BY publishing_account_id
    `, [tenantId, accountIds, periodDays]);

    const currMap = new Map();
    for (const r of currRes.rows) currMap.set(r.publishing_account_id, r);

    // 4. Agregat periode sebelumnya
    const prevRes = await pgQuery(`
      SELECT publishing_account_id,
             COALESCE(SUM(views), 0)::bigint as total_views,
             COALESCE(SUM(reach), 0)::bigint as total_reach,
             COALESCE(SUM(engagement), 0)::bigint as total_engagement,
             COALESCE(SUM(new_follows), 0)::bigint as total_new_follows,
             COALESCE(SUM(unfollows), 0)::bigint as total_unfollows
      FROM account_metric_daily
      WHERE tenant_id = $1
        AND publishing_account_id = ANY($2::text[])
        AND metric_date >= CURRENT_DATE - ($3 || ' days')::interval
        AND metric_date < CURRENT_DATE - ($4 || ' days')::interval
      GROUP BY publishing_account_id
    `, [tenantId, accountIds, periodDays * 2, periodDays]);

    const prevMap = new Map();
    for (const r of prevRes.rows) prevMap.set(r.publishing_account_id, r);

    // 5. Followers total terbaru per akun
    const latestFollowersRes = await pgQuery(`
      SELECT DISTINCT ON (publishing_account_id) publishing_account_id, followers_total
      FROM account_metric_daily
      WHERE tenant_id = $1 AND publishing_account_id = ANY($2::text[]) AND followers_total IS NOT NULL
      ORDER BY publishing_account_id, metric_date DESC
    `, [tenantId, accountIds]);

    const followersMap = new Map();
    for (const r of latestFollowersRes.rows) {
      followersMap.set(r.publishing_account_id, Number(r.followers_total));
    }

    let sumCurrViews = 0;
    let sumCurrReach = 0;
    let sumCurrEng = 0;
    let sumCurrNetFollows = 0;

    let sumPrevViews = 0;
    let sumPrevReach = 0;
    let sumPrevEng = 0;
    let sumPrevNetFollows = 0;

    const accountList = mappedAccounts.map(acc => {
      const c = currMap.get(acc.id) || {};
      const p = prevMap.get(acc.id) || {};

      const cViews = Number(c.total_views || 0);
      const cReach = Number(c.total_reach || 0);
      const cEng = Number(c.total_engagement || 0);
      const cVidViews = Number(c.total_video_views || 0);
      const cProfViews = Number(c.total_profile_views || 0);
      const cNewFollows = Number(c.total_new_follows || 0);
      const cUnfollows = Number(c.total_unfollows || 0);
      const cNetFollows = cNewFollows - cUnfollows;

      const pViews = Number(p.total_views || 0);
      const pReach = Number(p.total_reach || 0);
      const pEng = Number(p.total_engagement || 0);
      const pNetFollows = Number(p.total_new_follows || 0) - Number(p.total_unfollows || 0);

      sumCurrViews += cViews;
      sumCurrReach += cReach;
      sumCurrEng += cEng;
      sumCurrNetFollows += cNetFollows;

      sumPrevViews += pViews;
      sumPrevReach += pReach;
      sumPrevEng += pEng;
      sumPrevNetFollows += pNetFollows;

      return {
        id: acc.id,
        displayName: acc.display_name,
        platform: acc.platform,
        provider: acc.provider,
        brandId: acc.brandId,
        brandName: acc.brandName,
        insightsStatus: acc.insights_status || 'unknown',
        insightsCheckedAt: acc.insights_checked_at,
        followersTotal: followersMap.get(acc.id) ?? null,
        metrics: {
          views: cViews,
          reach: cReach,
          engagement: cEng,
          videoViews: cVidViews,
          profileViews: cProfViews,
          newFollows: cNewFollows,
          unfollows: cUnfollows,
          netFollows: cNetFollows
        },
        growth: {
          viewsPct: calcGrowth(cViews, pViews),
          reachPct: calcGrowth(cReach, pReach),
          engagementPct: calcGrowth(cEng, pEng),
          netFollowsPct: calcGrowth(cNetFollows, pNetFollows)
        }
      };
    });

    // 6. Susun matriks Brand -> Platform untuk ringkasan hierarkis
    const targetBrands = brandId ? brands.filter(b => b.id === brandId) : brands;
    const brandBreakdown = targetBrands.map(b => {
      const bAccounts = accountList.filter(a => a.brandId === b.id);
      const platformBuckets = new Map();

      for (const acc of bAccounts) {
        if (!platformBuckets.has(acc.platform)) {
          platformBuckets.set(acc.platform, {
            platform: acc.platform,
            accountCount: 0,
            handles: [],
            views: 0,
            reach: 0,
            engagement: 0,
            netFollows: 0,
            followersTotal: 0,
            hasFollowersTotal: false,
            insightsStatus: acc.insightsStatus
          });
        }
        const pb = platformBuckets.get(acc.platform);
        pb.accountCount++;
        pb.handles.push(acc.displayName);
        pb.views += acc.metrics.views;
        pb.reach += acc.metrics.reach;
        pb.engagement += acc.metrics.engagement;
        pb.netFollows += acc.metrics.netFollows;
        if (acc.followersTotal != null) {
          pb.followersTotal += acc.followersTotal;
          pb.hasFollowersTotal = true;
        }
        if (acc.insightsStatus === 'available' || acc.insightsStatus === 'ok') {
          pb.insightsStatus = 'available';
        }
      }

      const platforms = Array.from(platformBuckets.values()).map(pb => ({
        platform: pb.platform,
        accountCount: pb.accountCount,
        handles: pb.handles,
        views: pb.views,
        reach: pb.reach,
        engagement: pb.engagement,
        netFollows: pb.netFollows,
        followersTotal: pb.hasFollowersTotal ? pb.followersTotal : null,
        insightsStatus: pb.insightsStatus
      }));

      return {
        brandId: b.id,
        brandName: b.brand_name,
        accountCount: bAccounts.length,
        views: bAccounts.reduce((s, a) => s + a.metrics.views, 0),
        reach: bAccounts.reduce((s, a) => s + a.metrics.reach, 0),
        engagement: bAccounts.reduce((s, a) => s + a.metrics.engagement, 0),
        netFollows: bAccounts.reduce((s, a) => s + a.metrics.netFollows, 0),
        platforms
      };
    });

    return Response.json({
      success: true,
      data: {
        tenantId,
        period,
        periodDays,
        brands: brandListPayload,
        unmappedAccountsCount: unmappedAccounts.length,
        summary: {
          totalAccounts: accountList.length,
          views: sumCurrViews,
          reach: sumCurrReach,
          engagement: sumCurrEng,
          netFollows: sumCurrNetFollows,
          viewsGrowth: calcGrowth(sumCurrViews, sumPrevViews),
          reachGrowth: calcGrowth(sumCurrReach, sumPrevReach),
          engagementGrowth: calcGrowth(sumCurrEng, sumPrevEng),
          netFollowsGrowth: calcGrowth(sumCurrNetFollows, sumPrevNetFollows)
        },
        brandBreakdown,
        accounts: accountList
      }
    });
  } catch (err) {
    console.error('[API Analytics Accounts GET Error]:', err);
    return Response.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
});
