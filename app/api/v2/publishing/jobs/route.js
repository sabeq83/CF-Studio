import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import {
  listPublishingJobs,
  createPublishingJobs
} from '@/lib/publishing-repository';
import { validateScheduleRequest } from '@/lib/publishing-contract';
import { pgQuery } from '@/lib/db-pg';

export const dynamic = 'force-dynamic';

export const GET = withTenantContext(async (request) => {
  try {
    const tenantId = getActiveTenantId();
    const { searchParams } = new URL(request.url);

    const view = searchParams.get('view') || 'all';
    const status = searchParams.get('status') || 'all';
    const platform = searchParams.get('platform') || 'all';
    const accountId = searchParams.get('account_id') || searchParams.get('accountId') || 'all';
    const rawBrand = searchParams.get('brand') || searchParams.get('brand_profile') || 'all';
    const brand = rawBrand !== 'all' ? decodeURIComponent(rawBrand).trim() : 'all';
    const contentId = searchParams.get('content_id') || searchParams.get('contentId') || '';
    const date = searchParams.get('date') || '';
    const startDate = searchParams.get('start_date') || searchParams.get('startDate') || '';
    const endDate = searchParams.get('end_date') || searchParams.get('endDate') || '';
    const search = searchParams.get('search') || searchParams.get('q') || '';
    const includeSummary = ['1', 'true', 'yes'].includes(String(searchParams.get('includeSummary') || searchParams.get('include_summary') || '').toLowerCase());
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const offset = parseInt(searchParams.get('offset') || '0', 10);

    const result = await listPublishingJobs(tenantId, {
      view,
      status,
      platform,
      accountId,
      brand,
      contentId,
      date,
      startDate,
      endDate,
      search,
      includeSummary,
      limit,
      offset
    });

    return NextResponse.json({
      success: true,
      data: result.items,
      total: result.total,
      limit: result.limit,
      offset: result.offset,
      metrics: result.metrics,
      publishedTotal: result.publishedTotal,
      ...(result.summary ? { summary: result.summary } : {})
    });
  } catch (error) {
    console.error('[Publishing Jobs GET Error]:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Gagal memuat antrean jadwal publikasi.' },
      { status: error.status || 500 }
    );
  }
});

import { schedulePublishingJobs } from '@/lib/publishing-service';

export const POST = withTenantContext(async (request, user) => {
  try {
    const tenantId = getActiveTenantId();
    const rawBody = await request.json();

    if (rawBody?.action === 'clear-failed') {
      const { clearFailedPublishingJobs } = await import('@/lib/publishing-repository');
      const count = await clearFailedPublishingJobs(tenantId);
      return NextResponse.json({
        success: true,
        message: `${count} jadwal publikasi berstatus gagal berhasil dibersihkan.`,
        deletedCount: count
      });
    }

    const result = await schedulePublishingJobs({
      tenantId,
      userId: user?.id || null,
      rawBody
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error('[Publishing Jobs POST Error]:', error);
    return NextResponse.json(
      {
        success: false,
        code: error.code || 'SCHEDULE_ERROR',
        error: error.message || 'Gagal membuat jadwal publikasi.',
        reconnectUrl: error.reconnectUrl || null
      },
      { status: error.status || 400 }
    );
  }
});

export const DELETE = withTenantContext(async (request) => {
  try {
    const tenantId = getActiveTenantId();
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action');

    if (action === 'clear-failed') {
      const { clearFailedPublishingJobs } = await import('@/lib/publishing-repository');
      const count = await clearFailedPublishingJobs(tenantId);
      return NextResponse.json({
        success: true,
        message: `${count} jadwal publikasi berstatus gagal berhasil dibersihkan.`,
        deletedCount: count
      });
    }

    return NextResponse.json(
      { success: false, error: "Action tidak valid. Gunakan '?action=clear-failed'" },
      { status: 400 }
    );
  } catch (error) {
    console.error('[Publishing Jobs DELETE Error]:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status || 500 }
    );
  }
});

