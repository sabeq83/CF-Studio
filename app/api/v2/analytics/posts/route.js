import { withTenantContext, isTenantMenuDisabled } from '../../../../../lib/auth.js';
import { pgQuery } from '../../../../../lib/db-pg.js';
import {
  getTenantScopedBrands,
  getTenantMappedAccounts
} from '../../../../../lib/analytics-brand-mapper.js';

export const dynamic = 'force-dynamic';

const INTERACTIONS_SQL = `(
  COALESCE(pms.likes, 0) +
  COALESCE(pms.comments, 0) +
  COALESCE(pms.shares, 0) +
  COALESCE(pms.saves, 0)
)`;

const ENGAGEMENT_SCORE_SQL = `(
  COALESCE(pms.likes, 0) * 1 +
  COALESCE(pms.comments, 0) * 3 +
  COALESCE(pms.shares, 0) * 5 +
  COALESCE(pms.saves, 0) * 4 +
  COALESCE(pms.clicks, 0) * 2
)`;

const ALLOWED_SORT_COLUMNS = new Map([
  ['engagement_score', ENGAGEMENT_SCORE_SQL],
  ['views', 'pms.views'],
  ['reach', 'pms.reach'],
  ['interactions', INTERACTIONS_SQL],
  ['likes', 'pms.likes'],
  ['comments', 'pms.comments'],
  ['shares', 'pms.shares'],
  ['saves', 'pms.saves'],
  ['avg_watch_sec', 'pms.avg_watch_sec'],
  ['post_created_at', 'pms.post_created_at'],
  ['captured_at', 'pms.captured_at']
]);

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
    const period = searchParams.get('period') || null;
    const tag = searchParams.get('tag') || 'latest';
    const q = (searchParams.get('q') || '').trim();
    const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '50', 10), 1), 200);
    const offset = Math.max(parseInt(searchParams.get('offset') || '0', 10), 0);
    const sortBy = searchParams.get('sortBy') || 'engagement_score';
    const order = (searchParams.get('order') || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const insightAvailable = searchParams.get('insightAvailable');

    const sortExpr = ALLOWED_SORT_COLUMNS.get(sortBy) || ENGAGEMENT_SCORE_SQL;

    // 1. Saring akun berdasarkan brand milik tenant aktif dan RBAC user BEFORE SQL LIMIT/OFFSET
    const brands = await getTenantScopedBrands(tenantId, user);
    if (brandId && !brands.some(b => b.id === brandId)) {
      return Response.json(
        { success: false, error: 'Brand tidak ditemukan pada tenant atau akses Anda.' },
        { status: 403 }
      );
    }

    const { mappedAccounts } = await getTenantMappedAccounts({
      tenantId,
      brands,
      brandId,
      platform,
      onlyMapped: true
    });

    if (mappedAccounts.length === 0) {
      return Response.json({
        success: true,
        data: {
          posts: [],
          matrixStats: [],
          pagination: {
            total: 0,
            limit,
            offset,
            hasMore: false
          }
        }
      });
    }

    const accountMap = new Map(mappedAccounts.map(a => [a.id, a]));
    const allowedAccountIds = mappedAccounts.map(a => a.id);

    const whereConditions = [
      'pms.tenant_id = $1',
      'pms.publishing_account_id = ANY($2::text[])'
    ];
    const params = [tenantId, allowedAccountIds];

    if (tag && ['h24', 'h72', 'd7', 'latest'].includes(tag)) {
      params.push(tag);
      whereConditions.push(`pms.snapshot_tag = $${params.length}`);
    }

    if (platform) {
      params.push(platform);
      whereConditions.push(`pms.platform = $${params.length}`);
    }

    if (period === '7d' || period === '14d' || period === '30d') {
      const days = period === '30d' ? 30 : (period === '14d' ? 14 : 7);
      params.push(days);
      whereConditions.push(`COALESCE(pms.post_created_at, pms.captured_at) >= CURRENT_TIMESTAMP - ($${params.length} || ' days')::interval`);
    }

    if (insightAvailable === 'true') {
      whereConditions.push(`pms.insight_available = TRUE`);
    } else if (insightAvailable === 'false') {
      whereConditions.push(`pms.insight_available = FALSE`);
    }

    if (q) {
      params.push(`%${q}%`);
      whereConditions.push(`COALESCE(pj.title_snapshot, '') ILIKE $${params.length}`);
    }

    const whereSql = whereConditions.join(' AND ');

    // 2. Total count + ringkasan post per Brand × Platform (sebelum LIMIT/OFFSET)
    const [countRes, matrixRes] = await Promise.all([
      pgQuery(`
        SELECT COUNT(*)::bigint as total
        FROM post_metric_snapshots pms
        JOIN publishing_accounts pa ON pms.publishing_account_id = pa.id
        LEFT JOIN publishing_jobs pj ON pms.publishing_job_id = pj.id
        WHERE ${whereSql}
      `, params),
      pgQuery(`
        SELECT pms.publishing_account_id,
               pms.platform,
               COUNT(*)::bigint as post_count,
               COALESCE(SUM(pms.views), 0)::bigint as sum_views,
               COALESCE(SUM(pms.reach), 0)::bigint as sum_reach,
               COALESCE(SUM(pms.clicks), 0)::bigint as sum_clicks,
               COALESCE(SUM(${INTERACTIONS_SQL}), 0)::bigint as sum_interactions
        FROM post_metric_snapshots pms
        JOIN publishing_accounts pa ON pms.publishing_account_id = pa.id
        LEFT JOIN publishing_jobs pj ON pms.publishing_job_id = pj.id
        WHERE ${whereSql}
        GROUP BY pms.publishing_account_id, pms.platform
      `, params)
    ]);

    const total = Number(countRes.rows[0]?.total || 0);

    // Agregasi matrixStats ke level brandId + platform
    const matrixBuckets = new Map();
    for (const r of matrixRes.rows) {
      const mapped = accountMap.get(r.publishing_account_id);
      if (!mapped) continue;
      const key = `${mapped.brandId}::${r.platform}`;
      if (!matrixBuckets.has(key)) {
        matrixBuckets.set(key, {
          brandId: mapped.brandId,
          brandName: mapped.brandName,
          platform: r.platform,
          postCount: 0,
          views: 0,
          reach: 0,
          clicks: 0,
          interactions: 0
        });
      }
      const bucket = matrixBuckets.get(key);
      bucket.postCount += Number(r.post_count || 0);
      bucket.views += Number(r.sum_views || 0);
      bucket.reach += Number(r.sum_reach || 0);
      bucket.clicks += Number(r.sum_clicks || 0);
      bucket.interactions += Number(r.sum_interactions || 0);
    }

    // 3. Query data post yang sudah terfilter SQL
    const querySql = `
      SELECT pms.id, pms.publishing_job_id, pms.publishing_account_id,
             pms.platform, pms.external_post_id, pms.permalink,
             pms.post_created_at, pms.snapshot_tag, pms.source, pms.age_hours,
             pms.views, pms.reach, pms.clicks, pms.reactions,
             pms.likes, pms.comments, pms.shares, pms.saves,
             pms.avg_watch_sec, pms.total_watch_sec, pms.view_pct,
             pms.full_watch_rate, pms.skip_rate, pms.insight_available,
             pms.captured_at,
             ${INTERACTIONS_SQL} AS total_interactions,
             ${ENGAGEMENT_SCORE_SQL} AS engagement_score,
             pa.display_name as account_display_name,
             COALESCE(pj.title_snapshot, '(Tanpa Judul)') as title,
             pj.is_ai_generated,
             pj.media_url_snapshot as video_url
      FROM post_metric_snapshots pms
      JOIN publishing_accounts pa ON pms.publishing_account_id = pa.id
      LEFT JOIN publishing_jobs pj ON pms.publishing_job_id = pj.id
      WHERE ${whereSql}
      ORDER BY ${sortExpr} ${order} NULLS LAST, pms.captured_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `;

    const dataParams = [...params, limit, offset];
    const dataRes = await pgQuery(querySql, dataParams);

    const posts = dataRes.rows.map(row => {
      const mapped = accountMap.get(row.publishing_account_id);
      return {
        id: row.id,
        publishingJobId: row.publishing_job_id,
        publishingAccountId: row.publishing_account_id,
        accountDisplayName: row.account_display_name,
        brandId: mapped?.brandId || null,
        brandName: mapped?.brandName || row.account_display_name || 'Tanpa Brand',
        title: row.title,
        isAiGenerated: Boolean(row.is_ai_generated),
        videoUrl: row.video_url || null,
        platform: row.platform,
        externalPostId: row.external_post_id,
        permalink: row.permalink,
        postCreatedAt: row.post_created_at,
        snapshotTag: row.snapshot_tag,
        source: row.source,
        ageHours: row.age_hours != null ? Number(row.age_hours) : null,
        views: row.views != null ? Number(row.views) : null,
        reach: row.reach != null ? Number(row.reach) : null,
        clicks: row.clicks != null ? Number(row.clicks) : null,
        reactions: row.reactions != null ? Number(row.reactions) : null,
        likes: row.likes != null ? Number(row.likes) : null,
        comments: row.comments != null ? Number(row.comments) : null,
        shares: row.shares != null ? Number(row.shares) : null,
        saves: row.saves != null ? Number(row.saves) : null,
        interactions: Number(row.total_interactions || 0),
        avgWatchSec: row.avg_watch_sec != null ? Number(row.avg_watch_sec) : null,
        totalWatchSec: row.total_watch_sec != null ? Number(row.total_watch_sec) : null,
        viewPct: row.view_pct != null ? Number(row.view_pct) : null,
        fullWatchRate: row.full_watch_rate != null ? Number(row.full_watch_rate) : null,
        skipRate: row.skip_rate != null ? Number(row.skip_rate) : null,
        insightAvailable: Boolean(row.insight_available),
        engagementScore: Number(row.engagement_score || 0),
        capturedAt: row.captured_at
      };
    });

    return Response.json({
      success: true,
      data: {
        posts,
        matrixStats: Array.from(matrixBuckets.values()),
        pagination: {
          total,
          limit,
          offset,
          hasMore: offset + posts.length < total
        }
      }
    });
  } catch (err) {
    console.error('[API Analytics Posts GET Error]:', err);
    return Response.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
});
