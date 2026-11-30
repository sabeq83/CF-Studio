import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { buildProductionStatsCsv, getProductionStatsReport } from '@/lib/production-stats';

export const dynamic = 'force-dynamic';

export const GET = withTenantContext(async (request, _context, user) => {
  try {
    const { searchParams } = new URL(request.url);
    const isFullAccess = user.role === 'admin' || user.role === 'superadmin';
    const allowedAccounts = isFullAccess ? undefined : (user.assignedBrandNames || []);

    if (!isFullAccess && (!allowedAccounts || allowedAccounts.length === 0)) {
      return NextResponse.json(
        { success: false, error: 'Akun Anda belum memiliki akses ke brand mana pun.' },
        { status: 403 }
      );
    }

    const report = await getProductionStatsReport(searchParams, { allowedAccounts });
    const format = String(searchParams.get('format') || 'json').toLowerCase();

    if (format === 'csv') {
      const csv = buildProductionStatsCsv(report);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="statistik-produksi-${report.filters.dateFrom}-sd-${report.filters.dateTo}.csv"`,
          'Cache-Control': 'no-store'
        }
      });
    }

    return NextResponse.json({ success: true, ...report });
  } catch (error) {
    const status = error.status && Number.isInteger(error.status) ? error.status : 500;
    return NextResponse.json(
      { success: false, error: error.message || 'Gagal memuat statistik produksi.' },
      { status }
    );
  }
});
