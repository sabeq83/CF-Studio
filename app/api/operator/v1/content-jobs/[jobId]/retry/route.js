import { NextResponse } from 'next/server';
import { authenticateOperator, OperatorAuthError, runAsOperatorTenant } from '@/lib/operator-auth';
import { appendOperatorJobEvent, getOperatorJob } from '@/lib/db';
import { pgQuery } from '@/lib/db-pg';
import { retryPillarCampaign } from '@/lib/pillar-retry-helper';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request, { params }) {
  try {
    const identity = await authenticateOperator(request, null);
    if (!identity.scopes.includes('content:create') && !identity.scopes.includes('automation:write')) {
      throw new OperatorAuthError('Scope operator tidak mencukupi.', 'OPERATOR_SCOPE_FORBIDDEN', 403);
    }

    const { jobId } = await params;
    const body = await request.json().catch(() => ({}));
    const mode = body.mode === 'restart_all' ? 'restart_all' : 'smart_resume';
    const force = Boolean(body.force);
    const stage = typeof body.stage === 'string' && body.stage.trim() ? body.stage.trim() : null;
    const itemId = body.item_id ?? null;

    return await runAsOperatorTenant(identity, async () => {
      const job = await getOperatorJob(jobId);
      if (!job) {
        return NextResponse.json(
          { success: false, code: 'OPERATOR_JOB_NOT_FOUND', error: 'Job tidak ditemukan.' },
          { status: 404 }
        );
      }

      if (job.campaign_id) {
        const delegated = await retryPillarCampaign({
          campaignId: job.campaign_id,
          tenantId: identity.tenantId,
          itemId,
          mode,
          force,
          stage
        });
        if (!delegated.ok) {
          return NextResponse.json(
            {
              success: false,
              ...(delegated.code ? { code: delegated.code } : {}),
              error: delegated.error
            },
            { status: delegated.statusCode || 409 }
          );
        }

        await pgQuery(
          `UPDATE operator_jobs
           SET status = 'producing',
               current_stage = $1,
               error_code = NULL,
               error_message = NULL,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $2 AND tenant_id = $3`,
          [delegated.resumed_stage || 'producing', job.id, identity.tenantId]
        );
        await appendOperatorJobEvent(job.id, 'job_retried', {
          actor: identity.actor,
          delegated_campaign_id: job.campaign_id,
          resumed_stage: delegated.resumed_stage,
          forced: force
        });

        return NextResponse.json({
          success: true,
          target_id: job.id,
          pipeline_type: delegated.pipeline_type,
          campaign_id: job.campaign_id,
          item_id: delegated.item_id,
          resumed_stage: delegated.resumed_stage,
          mode: delegated.mode,
          forced: force,
          affected: delegated.affected,
          message: delegated.message
        });
      }

      const maxRetryGate = Number(process.env.OPERATOR_MAX_RETRY_ATTEMPTS || 6);
      if (Number(job.attempt_count || 0) >= maxRetryGate) {
        return NextResponse.json(
          {
            success: false,
            code: 'OPERATOR_RETRY_LIMIT_REACHED',
            error: `Job ${job.id} telah mencapai batas maksimum retry (${maxRetryGate} percobaan).`
          },
          { status: 409 }
        );
      }

      const canRecoverStuck = force && ['planning', 'queued', 'campaign_queued'].includes(job.status);
      if (job.status !== 'failed' && !canRecoverStuck) {
        return NextResponse.json(
          {
            success: false,
            code: 'OPERATOR_JOB_NOT_RETRYABLE',
            error: `Job ${job.id} berstatus '${job.status}'. Hanya job 'failed' (atau in-progress macet dengan force=true) yang dapat di-retry.`
          },
          { status: 409 }
        );
      }

      const updated = await pgQuery(
        `UPDATE operator_jobs
         SET status = 'queued',
             current_stage = 'queued',
             locked_at = NULL,
             locked_by = NULL,
             next_attempt_at = NULL,
             error_code = NULL,
             error_message = NULL,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 AND tenant_id = $2 AND status = $3
         RETURNING *`,
        [job.id, identity.tenantId, job.status]
      );
      if (!updated.rows[0]) {
        return NextResponse.json(
          { success: false, code: 'OPERATOR_JOB_CONCURRENT_UPDATE', error: 'Status job berubah saat akan di-retry.' },
          { status: 409 }
        );
      }

      await appendOperatorJobEvent(job.id, 'job_retried', {
        actor: identity.actor,
        previous_status: job.status,
        forced: force
      });

      return NextResponse.json({
        success: true,
        target_id: job.id,
        pipeline_type: 'operator_content_job',
        campaign_id: null,
        item_id: null,
        resumed_stage: 'planner',
        mode,
        forced: force,
        affected: 1,
        message: `Operator job ${job.id} dimasukkan kembali ke antrean planner.`
      });
    });
  } catch (error) {
    console.error('[Operator API] Retry content job failed:', error.code || error.name, error.message);
    return NextResponse.json(
      {
        success: false,
        code: error.code || 'OPERATOR_INTERNAL_ERROR',
        error: error.status && error.status < 500 ? error.message : 'Gagal me-retry operator job.'
      },
      { status: error.status || 500 }
    );
  }
}
