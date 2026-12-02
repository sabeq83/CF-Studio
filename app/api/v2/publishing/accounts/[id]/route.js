import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import {
  getPublishingAccountById,
  getPublishingAccountImpact,
  updatePublishingAccount,
  deletePublishingAccount
} from '@/lib/publishing-repository';

export const dynamic = 'force-dynamic';

const ALLOWED_ACCOUNT_STATUSES = ['active', 'paused', 'disconnected', 'inactive', 'archived'];

export const GET = withTenantContext(async (request, { params }) => {
  try {
    const { id } = await params;
    const tenantId = getActiveTenantId();
    const { searchParams } = new URL(request.url);
    const includeImpact = ['1', 'true', 'yes'].includes(String(searchParams.get('impact') || '').toLowerCase());
    const account = await getPublishingAccountById(tenantId, id, false);

    if (!account) {
      return NextResponse.json(
        { success: false, error: 'Akun publishing tidak ditemukan.' },
        { status: 404 }
      );
    }

    const impact = includeImpact ? await getPublishingAccountImpact(tenantId, id) : undefined;

    return NextResponse.json({
      success: true,
      data: account,
      ...(impact ? { impact } : {})
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status || 500 }
    );
  }
});

export const PATCH = withTenantContext(async (request, { params }) => {
  try {
    const { id } = await params;
    const tenantId = getActiveTenantId();
    const body = await request.json();

    if (body?.status !== undefined && !ALLOWED_ACCOUNT_STATUSES.includes(body.status)) {
      return NextResponse.json(
        { success: false, error: `Status akun '${body.status}' tidak valid.` },
        { status: 400 }
      );
    }

    const updated = await updatePublishingAccount(tenantId, id, body);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Akun publishing tidak ditemukan.' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: updated
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status || 400 }
    );
  }
});

export const DELETE = withTenantContext(async (request, { params }) => {
  try {
    const { id } = await params;
    const tenantId = getActiveTenantId();
    const { searchParams } = new URL(request.url);
    const force = ['1', 'true', 'yes'].includes(String(searchParams.get('force') || '').toLowerCase());

    const existing = await getPublishingAccountById(tenantId, id, false);
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Akun publishing tidak ditemukan.' },
        { status: 404 }
      );
    }

    const impact = await getPublishingAccountImpact(tenantId, id);
    if (impact.activeJobs > 0 && !force) {
      return NextResponse.json(
        {
          success: false,
          code: 'ACCOUNT_HAS_ACTIVE_JOBS',
          impact,
          error: `Akun ini masih memiliki ${impact.activeJobs} jadwal aktif. Batalkan jadwalnya terlebih dahulu atau pilih Arsipkan.`
        },
        { status: 409 }
      );
    }

    const deleted = await deletePublishingAccount(tenantId, id);
    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Akun publishing tidak ditemukan.' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      deletedId: id,
      impact,
      message: 'Akun publishing berhasil dihapus permanen.'
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status || 500 }
    );
  }
});
