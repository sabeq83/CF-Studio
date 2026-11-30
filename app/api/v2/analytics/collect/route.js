import { withTenantContext, isTenantMenuDisabled } from '../../../../../lib/auth.js';
import { collectMetrics } from '../../../../../lib/metrics-collector.js';
import {
  getTenantScopedBrands,
  getTenantMappedAccounts
} from '../../../../../lib/analytics-brand-mapper.js';

export const dynamic = 'force-dynamic';

const MANUAL_COOLDOWN_MS = 180 * 1000; // 3 menit cooldown per tenant+brand scope

function getCollectLocks() {
  if (!globalThis.__cfAnalyticsCollectLocks) {
    globalThis.__cfAnalyticsCollectLocks = new Map();
  }
  return globalThis.__cfAnalyticsCollectLocks;
}

export const POST = withTenantContext(async (req, _context, user) => {
  if (isTenantMenuDisabled(user, 'content_flow')) {
    return Response.json(
      { success: false, error: 'Menu CF Performance dinonaktifkan untuk tenant ini.' },
      { status: 403 }
    );
  }

  let body = {};
  try {
    body = await req.json();
  } catch (_) {}

  const tenantId = user.tenantId;
  const dryRun = Boolean(body?.dryRun);
  const rawBrandId = body?.brandId ? String(body.brandId).trim() : 'all';
  const brandId = rawBrandId && rawBrandId !== 'all' ? rawBrandId : null;
  const accountId = body?.accountId ? String(body.accountId).trim() : null;

  const brands = await getTenantScopedBrands(tenantId, user);
  if (brands.length === 0) {
    return Response.json(
      {
        success: false,
        error: 'Tidak ada brand terdaftar untuk tenant atau akses pengguna Anda.'
      },
      { status: 400 }
    );
  }

  if (brandId && !brands.some(b => b.id === brandId)) {
    return Response.json(
      {
        success: false,
        error: 'Brand yang dipilih tidak berada dalam tenant atau otorisasi Anda.'
      },
      { status: 403 }
    );
  }

  const { mappedAccounts, unmappedAccounts } = await getTenantMappedAccounts({
    tenantId,
    brands,
    brandId,
    accountId,
    onlyMapped: true
  });

  if (mappedAccounts.length === 0) {
    return Response.json({
      success: true,
      message: 'Tidak ada akun sosial aktif yang terhubung ke brand terpilih pada tenant ini.',
      data: {
        tenantId,
        brandId,
        dryRun,
        accountsProcessed: 0,
        skippedUnmappedCount: unmappedAccounts.length,
        dailyMetricRowsUpserted: 0,
        postSnapshotsUpserted: 0,
        apiCallsMade: 0,
        errors: [],
        details: []
      }
    });
  }

  const locks = getCollectLocks();
  const lockKey = `${tenantId}:${brandId || 'all'}`;
  const existing = locks.get(lockKey) || { inFlight: false, lastCompletedAt: 0 };

  if (existing.inFlight) {
    return Response.json(
      {
        success: false,
        error: 'Pengambilan data untuk scope brand ini masih berjalan. Mohon tunggu hingga selesai.'
      },
      { status: 409 }
    );
  }

  const nowMs = Date.now();
  if (!dryRun && existing.lastCompletedAt && nowMs - existing.lastCompletedAt < MANUAL_COOLDOWN_MS) {
    const retryAfterSec = Math.ceil((MANUAL_COOLDOWN_MS - (nowMs - existing.lastCompletedAt)) / 1000);
    return Response.json(
      {
        success: false,
        error: `Jeda cooldown aktif agar tidak membebani server dan batas API. Coba lagi dalam ${retryAfterSec} detik.`,
        retryAfterSec
      },
      { status: 429 }
    );
  }

  locks.set(lockKey, { ...existing, inFlight: true });

  try {
    console.log(
      `[API Analytics Collect] Memulai pengumpulan analitik (tenant: ${tenantId}, brand: ${brandId || 'all'}, ` +
      `accounts: ${mappedAccounts.length}, dryRun: ${dryRun})`
    );

    const result = await collectMetrics({
      tenantId,
      now: new Date(),
      dryRun,
      accountId,
      brandId,
      allowedAccountIds: mappedAccounts.map(a => a.id),
      allowedBrandsOnly: true,
      brands
    });

    if (!dryRun) {
      locks.set(lockKey, { inFlight: false, lastCompletedAt: Date.now() });
    } else {
      locks.set(lockKey, { ...existing, inFlight: false });
    }

    const scopeLabel = brandId
      ? (brands.find(b => b.id === brandId)?.brand_name || brandId)
      : `${brands.length} brand tenant`;

    return Response.json({
      success: true,
      cooldownSeconds: dryRun ? 0 : Math.floor(MANUAL_COOLDOWN_MS / 1000),
      message: dryRun
        ? `Simulasi (${scopeLabel}): ${result.accountsProcessed} akun brand diperiksa, ${result.apiCallsMade} panggilan API.`
        : `Pengumpulan selesai untuk ${scopeLabel}: ${result.accountsProcessed} akun, ${result.dailyMetricRowsUpserted} baris harian, ${result.postSnapshotsUpserted} snapshot post.`,
      data: result
    });
  } catch (err) {
    locks.set(lockKey, { ...existing, inFlight: false });
    console.error('[API Analytics Collect Error]:', err);
    return Response.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
});
