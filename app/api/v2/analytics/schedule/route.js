import { withTenantContext, isTenantMenuDisabled } from '../../../../../lib/auth.js';
import {
  getTenantCollectorSchedule,
  saveTenantCollectorSchedule
} from '../../../../../lib/metrics-scheduler.js';

export const dynamic = 'force-dynamic';

export const GET = withTenantContext(async (_req, _context, user) => {
  if (isTenantMenuDisabled(user, 'content_flow')) {
    return Response.json(
      { success: false, error: 'Menu CF Performance dinonaktifkan untuk tenant ini.' },
      { status: 403 }
    );
  }

  const schedule = await getTenantCollectorSchedule(user.tenantId);
  return Response.json({ success: true, data: schedule });
});

export const POST = withTenantContext(async (req, _context, user) => {
  if (isTenantMenuDisabled(user, 'content_flow')) {
    return Response.json(
      { success: false, error: 'Menu CF Performance dinonaktifkan untuk tenant ini.' },
      { status: 403 }
    );
  }

  if (user.role !== 'admin') {
    return Response.json(
      { success: false, error: 'Hanya Admin Tenant yang dapat mengubah jadwal pengambilan data otomatis.' },
      { status: 403 }
    );
  }

  let body = {};
  try {
    body = await req.json();
  } catch (_) {}

  const updated = await saveTenantCollectorSchedule(user.tenantId, {
    active: typeof body.active === 'boolean' ? body.active : undefined,
    targetHourWib: body.targetHourWib,
    targetMinuteWib: body.targetMinuteWib
  });

  return Response.json({
    success: true,
    message: updated.active
      ? `Jadwal harian otomatis diatur ke ${updated.scheduleTimeWib} (antrean bertahap multi-tenant).`
      : 'Jadwal pengambilan otomatis harian dijeda.',
    data: updated
  });
});
