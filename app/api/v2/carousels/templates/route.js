import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { listCarouselTemplates } from '@/lib/carousel-templates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withTenantContext(async () => {
  return NextResponse.json({
    success: true,
    templates: listCarouselTemplates()
  });
});
