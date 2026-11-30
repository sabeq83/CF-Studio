import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { tenantContext } from '@/lib/tenant-context';

export async function GET(req) {
  try {
    const currentUser = getCurrentUser(req);
    if (!currentUser || currentUser.tenantId === '__none__') {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: currentUser ? 403 : 401 });
    }
    const db = getDb();

    let brands = [];

    if (currentUser.role === 'admin' || currentUser.role === 'superadmin') {
      brands = await tenantContext.run(currentUser.tenantId, () => db.prepare(`
        SELECT id, brand_name, tone_of_voice, visual_signature, color_palette, forbidden_elements, brand_slogan_or_cta,
               editorial_brand_context, editorial_content_goal, editorial_content_pillars_json, guideline_filename, created_at,
               logo_url, brand_color, brand_tagline, default_cta_tiktok, tiktok_cta_mode, default_cta_facebook, default_cta_youtube,
               safety_notice_text, presenter_name, presenter_role, brand_location,
               finishing_skin, default_finishing_template
        FROM brand_profiles 
        WHERE tenant_id = ?
        ORDER BY brand_name ASC
      `).all(currentUser.tenantId));
    } else {
      // Regular user: return assigned brand profiles within active tenant
      brands = await tenantContext.run(currentUser.tenantId, () => db.prepare(`
        SELECT bp.id, bp.brand_name, bp.tone_of_voice, bp.visual_signature, bp.color_palette, bp.forbidden_elements, bp.brand_slogan_or_cta,
               bp.editorial_brand_context, bp.editorial_content_goal, bp.editorial_content_pillars_json, bp.guideline_filename, bp.created_at,
               bp.logo_url, bp.brand_color, bp.brand_tagline, bp.default_cta_tiktok, bp.tiktok_cta_mode, bp.default_cta_facebook, bp.default_cta_youtube,
               bp.safety_notice_text, bp.presenter_name, bp.presenter_role, bp.brand_location,
               bp.finishing_skin, bp.default_finishing_template
        FROM brand_profiles bp
        JOIN user_brands ub ON bp.id = ub.brand_id
        WHERE ub.user_id = ? AND bp.tenant_id = ?
        ORDER BY bp.brand_name ASC
      `).all(currentUser.id, currentUser.tenantId));
    }

    return NextResponse.json({ success: true, brands });
  } catch (error) {
    console.error('[API Brand Profiles GET Error]', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
