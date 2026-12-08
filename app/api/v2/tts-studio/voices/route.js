import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getTtsVoiceCatalog } from '@/lib/tts-studio-service';

export const dynamic = 'force-dynamic';

export const GET = withTenantContext(async (req, _ctx, user) => {
  try {
    const url = new URL(req.url);
    const provider = url.searchParams.get('provider') || undefined;
    const language = url.searchParams.get('language') || undefined;
    const data = await getTtsVoiceCatalog({
      provider,
      language,
      tenantId: user.tenantId
    });
    return NextResponse.json({
      success: true,
      tenant_id: user.tenantId,
      ...data
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status || 500 }
    );
  }
});
