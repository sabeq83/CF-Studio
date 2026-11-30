import { withTenantContext, isTenantMenuDisabled } from '../../../../../lib/auth.js';
import { pgQuery } from '../../../../../lib/db-pg.js';
import { getReplizCredentials } from '../../../../../lib/metrics-collector.js';
import {
  getTenantScopedBrands,
  getTenantMappedAccounts
} from '../../../../../lib/analytics-brand-mapper.js';
import { getTenantCollectorSchedule } from '../../../../../lib/metrics-scheduler.js';

export const dynamic = 'force-dynamic';

export const GET = withTenantContext(async (_req, _context, user) => {
  try {
    if (isTenantMenuDisabled(user, 'content_flow')) {
      return Response.json(
        { success: false, error: 'Menu CF Performance dinonaktifkan untuk tenant ini.' },
        { status: 403 }
      );
    }

    const tenantId = user.tenantId;

    // 1. Cek kredensial (tanpa membocorkan secret)
    const replizCreds = await getReplizCredentials(tenantId);
    const replizConfigured = Boolean(replizCreds.accessKey && replizCreds.secretKey);

    // 2. Ambil brand milik tenant + akun publishing yang terpetakan ke brand tenant
    const brands = await getTenantScopedBrands(tenantId, user);
    const { mappedAccounts, unmappedAccounts } = await getTenantMappedAccounts({
      tenantId,
      brands,
      onlyMapped: false
    });

    let availableCount = 0;
    let permissionMissingCount = 0;
    let unsupportedCount = 0;
    let unknownCount = 0;
    let metaFbCount = 0;

    for (const a of mappedAccounts) {
      if (a.provider === 'meta' && a.platform === 'facebook') metaFbCount++;
      const s = a.insights_status || 'unknown';
      if (s === 'available' || s === 'ok') availableCount++;
      else if (s === 'permission_missing') permissionMissingCount++;
      else if (s === 'unsupported' || s === 'unavailable') unsupportedCount++;
      else unknownCount++;
    }

    // 3. Status scheduler per tenant (WIB)
    const scheduler = await getTenantCollectorSchedule(tenantId);

    // 4. Statistik database baris tersimpan (khusus akun milik brand tenant ini)
    const mappedIds = mappedAccounts.map(a => a.id);
    const statsRes = mappedIds.length > 0
      ? await pgQuery(`
          SELECT
            (SELECT COUNT(*)::bigint FROM account_metric_daily WHERE tenant_id = $1 AND publishing_account_id = ANY($2::text[])) as account_metrics_count,
            (SELECT COUNT(*)::bigint FROM post_metric_snapshots WHERE tenant_id = $1 AND publishing_account_id = ANY($2::text[])) as post_snapshots_count,
            (SELECT MAX(metric_date) FROM account_metric_daily WHERE tenant_id = $1 AND publishing_account_id = ANY($2::text[])) as latest_metric_date,
            (SELECT MAX(captured_at) FROM post_metric_snapshots WHERE tenant_id = $1 AND publishing_account_id = ANY($2::text[])) as latest_snapshot_at
        `, [tenantId, mappedIds])
      : { rows: [{}] };
    const dbStats = statsRes.rows[0] || {};

    return Response.json({
      success: true,
      data: {
        tenantId,
        brands: brands.map(b => ({ id: b.id, brandName: b.brand_name })),
        credentials: {
          repliz: {
            configured: replizConfigured,
            apiUrl: replizCreds.apiUrl || 'https://api.repliz.com'
          },
          meta: {
            connectedPagesCount: metaFbCount
          }
        },
        scheduler,
        accounts: {
          total: mappedAccounts.length,
          unmappedCount: unmappedAccounts.length,
          insightsAvailable: availableCount,
          permissionMissing: permissionMissingCount,
          unsupported: unsupportedCount,
          unknown: unknownCount,
          list: mappedAccounts.map(a => ({
            id: a.id,
            displayName: a.display_name,
            brandId: a.brandId,
            brandName: a.brandName,
            platform: a.platform,
            provider: a.provider,
            status: a.status,
            insightsStatus: a.insights_status || 'unknown',
            insightsCheckedAt: a.insights_checked_at
          })),
          unmappedList: user.role === 'admin'
            ? unmappedAccounts.map(a => ({
                id: a.id,
                displayName: a.display_name,
                platform: a.platform,
                provider: a.provider
              }))
            : []
        },
        storage: {
          accountDailyRows: Number(dbStats.account_metrics_count || 0),
          postSnapshotsRows: Number(dbStats.post_snapshots_count || 0),
          latestMetricDate: dbStats.latest_metric_date || null,
          latestSnapshotAt: dbStats.latest_snapshot_at || null
        }
      }
    });
  } catch (err) {
    console.error('[API Analytics Health GET Error]:', err);
    return Response.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
});
