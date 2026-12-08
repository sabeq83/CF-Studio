import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getCompletedTtsBatches } from '@/lib/db';

export const dynamic = 'force-dynamic';

export const GET = withTenantContext(async () => {
  try {
    const batches = await getCompletedTtsBatches();
    return NextResponse.json({
      success: true,
      data: batches
    });
  } catch (error) {
    console.error('Error fetching completed TTS batches:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
});
