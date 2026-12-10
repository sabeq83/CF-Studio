import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { assertAllowedBrand } from '@/lib/operator-auth';
import { getStaticProjectById, approveOrRejectStaticProject } from '@/lib/static-repository';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withTenantContext(async (request, context, user) => {
  try {
    const tenantId = getActiveTenantId();
    const params = await context?.params;
    const projectId = String(params?.id || '').trim();
    const body = await request.json();

    const existing = await getStaticProjectById(tenantId, projectId);
    if (!existing) {
      return NextResponse.json(
        { success: false, code: 'STATIC_NOT_FOUND', error: `Gambar statis "${projectId}" tidak ditemukan.` },
        { status: 404 }
      );
    }

    if (user?.isOperator) {
      assertAllowedBrand(user, existing.brand_id);
    }

    const updated = await approveOrRejectStaticProject(tenantId, existing.id, {
      action: body?.action,
      actor: user?.username || user?.id || 'web_user',
      reason: body?.reason || ''
    });

    return NextResponse.json({ success: true, static_image: updated });
  } catch (error) {
    return NextResponse.json(
      { success: false, code: error.code || 'STATIC_APPROVAL_FAILED', error: error.message },
      { status: error.status || 500 }
    );
  }
});
