import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { assertAllowedBrand } from '@/lib/operator-auth';
import { getCarouselProjectById } from '@/lib/carousel-repository';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withTenantContext(async (request, context, user) => {
  try {
    const tenantId = getActiveTenantId();
    const params = await context?.params;
    const projectId = String(params?.id || '').trim();
    const project = await getCarouselProjectById(tenantId, projectId);
    if (!project) {
      return NextResponse.json(
        { success: false, code: 'CAROUSEL_NOT_FOUND', error: `Carousel "${projectId}" tidak ditemukan.` },
        { status: 404 }
      );
    }
    if (user?.isOperator) {
      assertAllowedBrand(user, project.brand_id);
    }
    return NextResponse.json({ success: true, carousel: project });
  } catch (error) {
    return NextResponse.json(
      { success: false, code: error.code || 'CAROUSEL_DETAIL_FAILED', error: error.message },
      { status: error.status || 500 }
    );
  }
});
