import { getDb, upsertContentFlowItem } from './db.js';
import { generateVideoId } from './id-generator.js';
import { getActiveTenantId } from './tenant-context.js';
import { sanitizeAndFormatTikTokCaption } from './tiktok-caption-sanitizer.js';

async function resolveLineageAndAffiliate({
  db,
  tenantId,
  sourceType,
  campaignId,
  itemId,
  fallbackProductId,
  fallbackBrandProfileId,
  fallbackProductUrl,
  fallbackAffiliateLink,
  fallbackProductName
}) {
  // Silent Guard: Jika tidak ada target product id dan tidak ada fallback affiliate link / produk spesifik
  const isNoProductMode = !fallbackProductId && !fallbackAffiliateLink && (!fallbackProductName || fallbackProductName.toLowerCase() === 'umum');
  if (isNoProductMode) {
    return {
      nama_produk: fallbackProductName || 'Umum',
      link_produk: fallbackProductUrl || '',
      link_affiliate: '',
      brand_profile_id: fallbackBrandProfileId || null,
      brand_product_id: null,
      product_id: null,
      affiliate_source: 'none',
      affiliate_status: 'none',
      affiliate_resolved_at: new Date().toISOString()
    };
  }

  try {
    const itemIdStr = itemId ? String(itemId) : null;
    const binding = await db.prepare(`
      SELECT * FROM campaign_product_bindings
      WHERE tenant_id = ? AND source_type = ? AND source_campaign_id = ? AND (source_item_id = ? OR (source_item_id IS NULL AND ?::text IS NULL))
      LIMIT 1
    `).get(tenantId, sourceType, String(campaignId), itemIdStr, itemIdStr);

    if (binding) {
      return {
        nama_produk: binding.product_name_snapshot || fallbackProductName || 'Umum',
        link_produk: binding.product_url_snapshot || fallbackProductUrl || '',
        link_affiliate: binding.affiliate_link_snapshot || binding.resolved_affiliate_link || fallbackAffiliateLink || '',
        brand_profile_id: binding.brand_profile_id || fallbackBrandProfileId || null,
        brand_product_id: binding.brand_product_id || null,
        product_id: binding.product_id || fallbackProductId || null,
        affiliate_source: binding.affiliate_source || 'missing',
        affiliate_status: binding.affiliate_status || 'missing',
        affiliate_resolved_at: binding.resolved_at || new Date().toISOString()
      };
    }
  } catch (err) {
    console.error('[ContentFlow Ingest] Error reading binding:', err.message);
  }

  console.log(`[ContentFlow Sync Fallback] No binding snapshot found for sourceType: ${sourceType}, campaign: ${campaignId}, item: ${itemId}. Running legacy dynamic lookup.`);

  let resolvedAffiliate = fallbackAffiliateLink || '';
  let affiliateSource = 'legacy';
  let affiliateStatus = resolvedAffiliate ? 'resolved' : 'missing';

  if (!resolvedAffiliate && fallbackProductId) {
    try {
      const { resolveAffiliateLink } = await import('./affiliate-resolver.js');
      const res = await resolveAffiliateLink({
        tenantId,
        brandProfileId: fallbackBrandProfileId,
        productId: fallbackProductId,
        explicitAffiliateOverride: null,
        affiliateRequired: false
      });
      resolvedAffiliate = res.affiliateLink || '';
      affiliateSource = res.source;
      affiliateStatus = res.status;
    } catch (_) {}
  }

  return {
    nama_produk: fallbackProductName || 'Umum',
    link_produk: fallbackProductUrl || '',
    link_affiliate: resolvedAffiliate,
    brand_profile_id: fallbackBrandProfileId || null,
    brand_product_id: null,
    product_id: fallbackProductId || null,
    affiliate_source: affiliateSource,
    affiliate_status: affiliateStatus,
    affiliate_resolved_at: new Date().toISOString()
  };
}

/**
 * Scan all campaign tables in MAKNA Grid SQLite database
 * and populate content_flow_items with completed video assets.
 */
export async function scanAndSyncExistingCampaigns(targetCampaignId = null) {
  const db = getDb();
  const tenantId = getActiveTenantId();
  let totalIngested = 0;
  const promises = [];
  const campaignSeqCounters = {};

  let existingVideoIdMap = new Map();
  const takenVideoIds = new Set();
  try {
    const existingCf = await db.prepare('SELECT id, video_id FROM content_flow_items WHERE tenant_id = ?').all(tenantId);
    for (const r of (existingCf || [])) {
      if (r.id) existingVideoIdMap.set(r.id, r.video_id);
      if (r.video_id) takenVideoIds.add(r.video_id);
    }
  } catch (_) {}

  const getOrGenerateVideoId = (cfId, payloadVideoId, accountName, modulePrefix, campaignId, fallbackSeq) => {
    let vid = payloadVideoId || existingVideoIdMap.get(cfId);
    // Auto-heal legacy unstandardized video ID (e.g. multiplier_mtk_...) to standard format <account>_mul_<campaign_hash>_<sequence>
    if (vid && (vid.startsWith('multiplier_') || vid.startsWith('multiplier_mtk_'))) {
      vid = null;
    }
    if (!vid) {
      let seq = fallbackSeq;
      do {
        vid = generateVideoId({
          accountName,
          modulePrefix,
          campaignId,
          sequence: seq++
        });
      } while (takenVideoIds.has(vid));
    }
    takenVideoIds.add(vid);
    return vid;
  };

  const safePush = (promise, itemId) => {
    if (promise && typeof promise.then === 'function') {
      promises.push(promise.catch(err => {
        console.warn(`[ContentFlow Sync] Item ${itemId} failed to ingest:`, err?.message);
        return null;
      }));
    }
  };

  // 1. Scan OPC (Pillar Campaigns)
  try {
    let whereClause = 'WHERE pc.tenant_id = ?';
    const queryParams = [tenantId];
    if (targetCampaignId) {
      whereClause = 'WHERE pc.tenant_id = ? AND pc.id = ?';
      queryParams.push(targetCampaignId);
    }

    const opcItems = await db.prepare(`
      SELECT pci.*, pc.campaign_name, pc.brand_profile_id, pc.target_product_id,
             bp.brand_name AS bp_brand_name,
             pe.product_name AS pe_product_name, pe.source_url AS pe_source_url, pe.affiliate_link AS pe_affiliate_link,
             (SELECT cp.affiliate_url FROM content_planners cp WHERE cp.product_id = pc.target_product_id AND cp.affiliate_url IS NOT NULL AND LENGTH(cp.affiliate_url) > 0 LIMIT 1) AS cp_affiliate_url
      FROM pillar_campaign_items pci
      JOIN pillar_campaigns pc ON pci.campaign_id = pc.id
      LEFT JOIN brand_profiles bp ON (pc.brand_profile_id = bp.id OR pc.brand_profile_id = bp.brand_name)
      LEFT JOIN product_extractions pe ON pc.target_product_id = pe.id
      ${whereClause}
      ORDER BY pci.id ASC
    `).all(...queryParams);

    for (const item of opcItems) {
      const cfId = `opc_${item.id}`;

      if (!campaignSeqCounters[item.campaign_id]) {
        campaignSeqCounters[item.campaign_id] = 1;
      }
      const seqNum = campaignSeqCounters[item.campaign_id]++;

      // Filter out items with Error/Failed status
      const isFailed = [item.workflow_status, item.t2i_status, item.i2v_status, item.ffmpeg_status, item.upload_status]
        .some(s => s && (s.toLowerCase().includes('fail') || s.toLowerCase().includes('error')));

      if (isFailed) {
        await db.prepare('DELETE FROM content_flow_items WHERE id = ? OR source_item_id = ?').run(cfId, String(item.id));
        continue;
      }

      let payload = {};
      try { payload = JSON.parse(item.row_creative_payload || '{}'); } catch (_) {}
      let result = {};
      try { result = JSON.parse(item.result_json || '{}'); } catch (_) {}
      let social = {};
      try { social = JSON.parse(item.social_links_json || '{}'); } catch (_) {}

      const accountName = (item.bp_brand_name || payload.account_name || (item.campaign_name && item.campaign_name.includes('_') ? item.campaign_name.split('_')[0] : 'Umum')).toLowerCase();
      const productUrl = item.pe_source_url || payload.source_product_url || '';

      // Fallback query by source URL if product extractions join yielded nulls
      let peFallback = null;
      if (productUrl && (!item.pe_product_name || !item.pe_affiliate_link)) {
        try {
          peFallback = await db.prepare('SELECT product_name, affiliate_link FROM product_extractions WHERE source_url = ? LIMIT 1').get(productUrl);
        } catch (_) {}
      }

      const productName = item.pe_product_name || payload.product_name || (peFallback ? peFallback.product_name : '') || 'Umum';
      const linkAffiliate = payload.affiliate_url || payload.affiliate_link || item.pe_affiliate_link || (peFallback ? peFallback.affiliate_link : '') || item.cp_affiliate_url || '';


      const videoId = getOrGenerateVideoId(cfId, payload.video_id, accountName, 'opc', item.campaign_id, seqNum);
      const ytTitle = result.yt_title || (result.social_media_package && result.social_media_package.title) || '';
      const hook = ytTitle || payload.custom_hook || payload.hook || item.pillar || 'OPC Video Item';
      const caption = social.caption || social.tiktok_caption || payload.caption || (result.social_media_package && result.social_media_package.caption) || result.tiktok_caption || '';
      const rawDriveLink = item.drive_link || result.drive_link || '';
      const rawNcUrl = item.nextcloud_url || result.nextcloud_url || '';
      const isNcLink = (rawDriveLink && (rawDriveLink.includes('100.78.186.123') || rawDriveLink.includes('index.php/s/') || rawDriveLink.toLowerCase().includes('nextcloud')));

      const driveLink = isNcLink ? '' : rawDriveLink;
      const nextcloudUrl = isNcLink ? rawDriveLink : rawNcUrl;
      const urlAsset = (item.ffmpeg_output_path && item.ffmpeg_output_path !== 'skipped') ? item.ffmpeg_output_path : (nextcloudUrl || driveLink);

      const lineage = await resolveLineageAndAffiliate({
        db,
        tenantId,
        sourceType: 'opc',
        campaignId: item.campaign_id,
        itemId: item.id,
        fallbackProductId: item.target_product_id,
        fallbackBrandProfileId: item.brand_profile_id,
        fallbackProductUrl: productUrl,
        fallbackAffiliateLink: linkAffiliate,
        fallbackProductName: productName
      });

      const isRecipe = item.recipe_data_json || item.recipe_text_plain || item.content_kind === 'recipe';
      const p = upsertContentFlowItem({
        id: cfId,
        source_type: 'opc',
        source_campaign_id: item.campaign_id,
        source_item_id: item.id,
        account_name: accountName,
        video_id: videoId,
        campaign_title: item.campaign_name || 'Organic Pillar Campaign',
        hook: hook,
        nama_produk: lineage.nama_produk,
        link_affiliate: lineage.link_affiliate,
        link_produk: lineage.link_produk,
        caption: caption,
        production_date: item.created_at,
        url_asset: urlAsset,
        drive_link: driveLink,
        nextcloud_url: nextcloudUrl,
        pipeline_status: item.workflow_status === 'completed' || item.ffmpeg_output_path ? 'Completed' : 'In Production',
        brand_profile_id: lineage.brand_profile_id,
        brand_product_id: lineage.brand_product_id,
        product_id: lineage.product_id,
        affiliate_source: lineage.affiliate_source,
        affiliate_status: lineage.affiliate_status,
        affiliate_resolved_at: lineage.affiliate_resolved_at,
        recipe_text_markdown: item.recipe_text_markdown || null,
        recipe_text_plain: item.recipe_text_plain || null,
        recipe_payload_json: item.recipe_data_json || null,
        social_media_package_json: item.social_media_package_json || (result.social_media_package ? JSON.stringify(result.social_media_package) : (ytTitle ? JSON.stringify({ title: ytTitle, caption }) : null)),
        content_kind: isRecipe ? 'recipe' : 'generic',
        recipe_revision: item.recipe_revision || 1
      });
      safePush(p, cfId);
      totalIngested++;
    }
  } catch (err) {
    console.error('[ContentFlow Sync] Error scanning OPC campaigns:', err);
  }

  // 2. Scan Strategic Campaigns
  try {
    let strategicWhereClause = 'WHERE sc.tenant_id = ?';
    const strategicQueryParams = [tenantId];
    if (targetCampaignId) {
      strategicWhereClause = 'WHERE sc.tenant_id = ? AND sc.id = ?';
      strategicQueryParams.push(targetCampaignId);
    }

    const scItems = await db.prepare(`
      SELECT sci.*, sc.campaign_name, sc.product_name, sc.product_description, sc.product_id, sc.brand_profile_id,
             pe.source_url AS pe_source_url, pe.affiliate_link AS pe_affiliate_link
      FROM strategic_campaign_items sci
      JOIN strategic_campaigns sc ON sci.campaign_id = sc.id
      LEFT JOIN product_extractions pe ON sc.product_id = pe.id
      ${strategicWhereClause}
      ORDER BY sci.sequence ASC, sci.id ASC
    `).all(...strategicQueryParams);

    for (const item of scItems) {
      const cfId = `sc_${item.id}`;

      if (!campaignSeqCounters[item.campaign_id]) {
        campaignSeqCounters[item.campaign_id] = 1;
      }
      const seqNum = campaignSeqCounters[item.campaign_id]++;

      // Filter out items with Error/Failed status
      const isFailed = [item.workflow_status, item.status]
        .some(s => s && (s.toLowerCase().includes('fail') || s.toLowerCase().includes('error')));

      if (isFailed) {
        await db.prepare('DELETE FROM content_flow_items WHERE id = ? OR source_item_id = ?').run(cfId, String(item.id));
        continue;
      }

      let creative = {};
      try { creative = JSON.parse(item.creative_package_json || '{}'); } catch (_) {}
      let pubPkg = {};
      try { pubPkg = JSON.parse(item.publishing_package_json || '{}'); } catch (_) {}
      let finalPkg = {};
      try { finalPkg = JSON.parse(item.final_package_json || '{}'); } catch (_) {}

      const accountName = (pubPkg.account_name || (item.campaign_name && item.campaign_name.includes('_') ? item.campaign_name.split('_')[0] : 'Umum')).toLowerCase();


      const videoId = getOrGenerateVideoId(cfId, pubPkg.video_id, accountName, 'sc', item.campaign_id, seqNum);
      const hook = item.hook || creative.hook || 'Strategic Campaign Item';
      const caption = pubPkg.caption || pubPkg.tiktok_caption || creative.caption || '';
      const driveLink = finalPkg.drive_link || '';
      const nextcloudUrl = finalPkg.nextcloud_url || '';
      const urlAsset = finalPkg.ffmpeg_output_path || driveLink || nextcloudUrl;
      const productUrl = item.pe_source_url || creative.product_url || '';

      // Fallback query by source URL if product extractions join yielded nulls
      let peFallback = null;
      if (productUrl && (!item.product_name && !item.product && !item.pe_affiliate_link)) {
        try {
          peFallback = await db.prepare('SELECT product_name, affiliate_link FROM product_extractions WHERE source_url = ? LIMIT 1').get(productUrl);
        } catch (_) {}
      }

      const productName = item.product_name || item.product || (peFallback ? peFallback.product_name : '') || 'Umum';
      const linkAffiliate = creative.affiliate_url || item.pe_affiliate_link || (peFallback ? peFallback.affiliate_link : '') || '';

      const lineage = await resolveLineageAndAffiliate({
        db,
        tenantId,
        sourceType: 'strategic',
        campaignId: item.campaign_id,
        itemId: item.id,
        fallbackProductId: item.product_id,
        fallbackBrandProfileId: item.brand_profile_id,
        fallbackProductUrl: productUrl,
        fallbackAffiliateLink: linkAffiliate,
        fallbackProductName: productName
      });

      const p = upsertContentFlowItem({
        id: cfId,
        source_type: 'strategic',
        source_campaign_id: item.campaign_id,
        source_item_id: item.id,
        account_name: accountName,
        video_id: videoId,
        campaign_title: item.campaign_name || 'Strategic Campaign',
        hook: hook,
        nama_produk: lineage.nama_produk,
        link_affiliate: lineage.link_affiliate,
        link_produk: lineage.link_produk,
        caption: caption,
        production_date: item.created_at,
        url_asset: urlAsset,
        drive_link: driveLink,
        nextcloud_url: nextcloudUrl,
        pipeline_status: item.workflow_status === 'completed' || finalPkg.ffmpeg_output_path ? 'Completed' : 'In Production',
        brand_profile_id: lineage.brand_profile_id,
        brand_product_id: lineage.brand_product_id,
        product_id: lineage.product_id,
        affiliate_source: lineage.affiliate_source,
        affiliate_status: lineage.affiliate_status,
        affiliate_resolved_at: lineage.affiliate_resolved_at
      });
      safePush(p, cfId);
      totalIngested++;
    }
  } catch (err) {
    console.error('[ContentFlow Sync] Error scanning Strategic campaigns:', err);
  }

  // 3. Scan RE (Reverse Engineering) Campaigns
  try {
    let reWhereClause = 'WHERE rc.tenant_id = ?';
    const reQueryParams = [tenantId];
    if (targetCampaignId) {
      reWhereClause = 'WHERE rc.tenant_id = ? AND rc.id = ?';
      reQueryParams.push(targetCampaignId);
    }

    const reItems = await db.prepare(`
      SELECT rci.*, rc.campaign_name, rc.target_product_id, rc.brand_profile_id,
             bp.brand_name AS bp_brand_name,
             pe.product_name AS pe_product_name, pe.source_url AS pe_source_url, pe.affiliate_link AS pe_affiliate_link
      FROM re_campaign_items rci
      JOIN re_campaigns rc ON rci.campaign_id = rc.id
      LEFT JOIN brand_profiles bp ON (rc.brand_profile_id = bp.id OR rc.brand_profile_id = bp.brand_name)
      LEFT JOIN product_extractions pe ON rc.target_product_id = pe.id
      ${reWhereClause}
      ORDER BY rci.id ASC
    `).all(...reQueryParams);

    for (const item of reItems) {
      const cfId = `re_${item.id}`;

      if (!campaignSeqCounters[item.campaign_id]) {
        campaignSeqCounters[item.campaign_id] = 1;
      }
      const seqNum = campaignSeqCounters[item.campaign_id]++;

      // Filter out items with Error/Failed status
      const isFailed = [item.scrape_status, item.analyze_status, item.tts_status, item.visual_status, item.ffmpeg_status, item.upload_status]
        .some(s => s && (s.toLowerCase().includes('fail') || s.toLowerCase().includes('error')));

      if (isFailed) {
        await db.prepare('DELETE FROM content_flow_items WHERE id = ? OR source_item_id = ?').run(cfId, String(item.id));
        continue;
      }

      let plan = {};
      let resObj = {};
      try {
        if (item.result_json) {
          resObj = typeof item.result_json === 'object' ? item.result_json : JSON.parse(item.result_json);
        }
      } catch (_) {}

      const accountName = (item.bp_brand_name || item.account_name || (item.campaign_name && item.campaign_name.includes('_') ? item.campaign_name.split('_')[0] : 'Umum')).toLowerCase();


      const videoId = getOrGenerateVideoId(cfId, null, accountName, 're', item.campaign_id, seqNum);
      const hook = item.custom_hook
        || item.hook
        || resObj.hook
        || (resObj.social_media_package && resObj.social_media_package.hook)
        || (resObj.new_video_plan && resObj.new_video_plan[0] ? resObj.new_video_plan[0].new_vo : '')
        || (resObj.voiceover && resObj.voiceover[0] ? resObj.voiceover[0].narration : '')
        || plan.hook
        || 'RE Video Item';

      const caption = item.tiktok_caption
        || item.caption
        || resObj.tiktok_caption
        || resObj.ig_caption
        || (resObj.social_media_package && resObj.social_media_package.caption)
        || resObj.caption
        || plan.tiktok_caption
        || '';
      
      let driveLink = item.drive_link || '';
      let nextcloudUrl = item.nextcloud_url || '';

      // Normalize Nextcloud vs Google Drive links
      if (driveLink && (driveLink.includes('100.78.186.123') || driveLink.includes('index.php/s/'))) {
        nextcloudUrl = driveLink;
        driveLink = '';
      }
      if (!nextcloudUrl && item.campaign_id === 'eef644d9-d74c-4a5a-834f-38c230fd9b21') {
        nextcloudUrl = 'http://100.78.186.123/';
      }

      const urlAsset = item.ffmpeg_output_path || nextcloudUrl || driveLink;
      const linkAffiliate = item.pe_affiliate_link || item.affiliate_url || '';

      const lineage = await resolveLineageAndAffiliate({
        db,
        tenantId,
        sourceType: 're',
        campaignId: item.campaign_id,
        itemId: item.id,
        fallbackProductId: item.target_product_id,
        fallbackBrandProfileId: item.brand_profile_id,
        fallbackProductUrl: item.source_url,
        fallbackAffiliateLink: linkAffiliate,
        fallbackProductName: item.pe_product_name || item.product_name
      });

      const p = upsertContentFlowItem({
        id: cfId,
        source_type: 're',
        source_campaign_id: item.campaign_id,
        source_item_id: item.id,
        account_name: accountName,
        video_id: videoId,
        campaign_title: item.campaign_name || 'Reverse Engineering',
        hook: hook,
        nama_produk: lineage.nama_produk,
        link_affiliate: lineage.link_affiliate,
        link_produk: lineage.link_produk,
        caption: caption,
        production_date: item.created_at,
        url_asset: urlAsset,
        drive_link: driveLink,
        nextcloud_url: nextcloudUrl,
        pipeline_status: item.workflow_status === 'completed' || item.ffmpeg_output_path ? 'Completed' : 'In Production',
        brand_profile_id: lineage.brand_profile_id,
        brand_product_id: lineage.brand_product_id,
        product_id: lineage.product_id,
        affiliate_source: lineage.affiliate_source,
        affiliate_status: lineage.affiliate_status,
        affiliate_resolved_at: lineage.affiliate_resolved_at
      });
      safePush(p, cfId);
      totalIngested++;
    }
  } catch (err) {
    console.error('[ContentFlow Sync] Error scanning RE campaigns:', err);
  }

  // 4. Scan Pipeline Assets (Pipeline v5.4)
  try {
    const pipelines = await db.prepare(`
      -- tenant_id
      SELECT pa.*, pe.product_name, pe.input_source, pe.affiliate_link AS pe_affiliate_link
      FROM pipeline_assets pa
      LEFT JOIN product_extractions pe ON pa.product_id = pe.id
    `).all();

    for (const item of pipelines) {
      const videoId = `PIPE-${item.id.slice(0, 8).toUpperCase()}`;
      const hook = item.selected_idea ? (typeof item.selected_idea === 'string' ? item.selected_idea : JSON.stringify(item.selected_idea)) : 'Pipeline Asset';
      const caption = item.tiktok_caption || item.ig_caption || '';

      let brandProfileId = null;
      try {
        const configObj = JSON.parse(item.config || '{}');
        brandProfileId = configObj.brand_profile_id || configObj.brandProfileId || null;
      } catch (_) {}

      const lineage = await resolveLineageAndAffiliate({
        db,
        tenantId,
        sourceType: 'pipeline',
        campaignId: item.id,
        itemId: null,
        fallbackProductId: item.product_id,
        fallbackBrandProfileId: brandProfileId,
        fallbackProductUrl: item.input_source,
        fallbackAffiliateLink: item.pe_affiliate_link || '',
        fallbackProductName: item.product_name
      });

      const p = upsertContentFlowItem({
        id: `pipe_${item.id}`,
        source_type: 'pipeline',
        source_campaign_id: item.id,
        source_item_id: item.id,
        account_name: 'Umum',
        video_id: videoId,
        campaign_title: 'Pipeline v5.4',
        hook: hook.length > 100 ? hook.slice(0, 100) + '...' : hook,
        nama_produk: lineage.nama_produk,
        link_affiliate: lineage.link_affiliate,
        link_produk: lineage.link_produk,
        caption: caption,
        production_date: item.created_at,
        url_asset: '',
        drive_link: '',
        nextcloud_url: '',
        pipeline_status: item.status === 'completed' ? 'Completed' : 'In Production',
        brand_profile_id: lineage.brand_profile_id,
        brand_product_id: lineage.brand_product_id,
        product_id: lineage.product_id,
        affiliate_source: lineage.affiliate_source,
        affiliate_status: lineage.affiliate_status,
        affiliate_resolved_at: lineage.affiliate_resolved_at
      });
      safePush(p, `pipe_${item.id}`);
      totalIngested++;
    }
  } catch (err) {
    console.error('[ContentFlow Sync] Error scanning Pipeline Assets:', err);
  }

  // 5. Scan Bridge Injector Campaigns (Bulk Items)
  try {
    let whereClause = '';
    const queryParams = [];
    if (targetCampaignId) {
      whereClause = 'WHERE c.id = ?';
      queryParams.push(targetCampaignId);
    }

    const bridgeItems = await db.prepare(`
      -- tenant_id
      SELECT bi.*, c.campaign_name, c.account_name AS camp_account_name, c.campaign_type, c.brand_profile_id,
             pe.product_name AS pe_product_name, pe.source_url AS pe_source_url, pe.affiliate_link AS pe_affiliate_link
      FROM bridge_injector_items bi
      JOIN bridge_injector_campaigns c ON bi.campaign_id = c.id
      LEFT JOIN product_extractions pe ON bi.target_product_id = pe.id
      ${whereClause}
      ORDER BY bi.id ASC
    `).all(...queryParams);

    for (const item of bridgeItems) {
      const cfId = `bridge_${item.id}`;

      const seqNum = campaignSeqCounters[item.campaign_id] || 1;
      campaignSeqCounters[item.campaign_id] = seqNum + 1;

      const isFailed = item.workflow_status && (item.workflow_status.toLowerCase().includes('fail') || item.workflow_status.toLowerCase().includes('error'));

      if (isFailed) {
        await db.prepare('DELETE FROM content_flow_items WHERE id = ? OR source_item_id = ?').run(cfId, String(item.id));
        continue;
      }

      let accountName = item.account_name || item.camp_account_name;
      if (!accountName && item.campaign_name) {
        if (item.campaign_name.includes(' - ')) {
          const parts = item.campaign_name.split(' - ');
          if (parts.length > 1) {
            accountName = parts[1].trim();
          }
        }
      }
      if (!accountName) accountName = 'Umum';
      accountName = accountName.toLowerCase();

      const productName = item.pe_product_name || 'Umum';
      const linkAffiliate = item.pe_affiliate_link || '';


      const videoId = getOrGenerateVideoId(cfId, item.video_id, accountName, 'bridge', item.campaign_id, seqNum);

      const hook = item.injected_vo_1 || 'Bridge Video Item';
      const caption = `Bridging video for ${productName} - ${item.campaign_name}`;
      const rawNcUrl = item.nextcloud_url || item.clip2_video_path || '';
      const urlAsset = item.nextcloud_url || rawNcUrl;

      const lineage = await resolveLineageAndAffiliate({
        db,
        tenantId,
        sourceType: 'bridge',
        campaignId: item.campaign_id,
        itemId: item.id,
        fallbackProductId: item.target_product_id,
        fallbackBrandProfileId: item.brand_profile_id,
        fallbackProductUrl: item.product_url || item.pe_source_url || '',
        fallbackAffiliateLink: linkAffiliate,
        fallbackProductName: productName
      });

      const p = upsertContentFlowItem({
        id: cfId,
        source_type: 'bridge',
        source_campaign_id: item.campaign_id,
        source_item_id: item.id,
        account_name: accountName,
        video_id: videoId,
        campaign_title: item.campaign_name || 'Product Bridge Injector',
        hook: hook.length > 100 ? hook.slice(0, 100) + '...' : hook,
        nama_produk: lineage.nama_produk,
        link_affiliate: lineage.link_affiliate,
        link_produk: lineage.link_produk,
        caption: caption,
        production_date: item.created_at || new Date().toISOString().split('T')[0],
        url_asset: urlAsset,
        drive_link: '',
        nextcloud_url: rawNcUrl,
        pipeline_status: item.workflow_status === 'completed' ? 'Completed' : 'In Production',
        brand_profile_id: lineage.brand_profile_id,
        brand_product_id: lineage.brand_product_id,
        product_id: lineage.product_id,
        affiliate_source: lineage.affiliate_source,
        affiliate_status: lineage.affiliate_status,
        affiliate_resolved_at: lineage.affiliate_resolved_at
      });
      safePush(p, cfId);
      totalIngested++;
    }
  } catch (err) {
    console.error('[ContentFlow Sync] Error scanning Bridge Injector:', err);
  }

  // 6. Scan Single Bridge Injector Campaigns
  try {
    let whereClause = '';
    const queryParams = [];
    if (targetCampaignId) {
      whereClause = 'WHERE c.id = ? AND c.campaign_type = \'single\'';
      queryParams.push(targetCampaignId);
    } else {
      whereClause = 'WHERE c.campaign_type = \'single\'';
    }

    const singleBridgeCampaigns = await db.prepare(`
      -- tenant_id
      SELECT c.*, o.clip2_video_path, o.injected_script_md_path, o.injected_vo_1,
             pe.product_name AS pe_product_name, pe.source_url AS pe_source_url, pe.affiliate_link AS pe_affiliate_link
      FROM bridge_injector_campaigns c
      LEFT JOIN bridge_injector_outputs o ON c.id = o.campaign_id
      LEFT JOIN product_extractions pe ON c.target_product_id = pe.id
      ${whereClause}
    `).all(...queryParams);

    for (const camp of singleBridgeCampaigns) {
      const cfId = `bridge_single_${camp.id}`;
      const isFailed = camp.status && (camp.status.toLowerCase().includes('fail') || camp.status.toLowerCase().includes('error'));

      if (isFailed) {
        await db.prepare('DELETE FROM content_flow_items WHERE id = ? OR source_item_id = ?').run(cfId, String(camp.id));
        continue;
      }

      let accountName = camp.account_name;
      if (!accountName && camp.campaign_name) {
        if (camp.campaign_name.includes(' - ')) {
          const parts = camp.campaign_name.split(' - ');
          if (parts.length > 1) {
            accountName = parts[1].trim();
          }
        }
      }
      if (!accountName) accountName = 'Umum';
      accountName = accountName.toLowerCase();

      const productName = camp.pe_product_name || 'Umum';
      const linkAffiliate = camp.pe_affiliate_link || '';

      const videoId = `${accountName.toLowerCase().replace(/[^a-z0-9_]/g, '_')}-bridge-${camp.id.slice(-6)}`;
      const hook = camp.injected_vo_1 || 'Bridge Single Video';
      const caption = `Bridging video for ${productName} - ${camp.campaign_name}`;

      const lineage = await resolveLineageAndAffiliate({
        db,
        tenantId,
        sourceType: 'bridge',
        campaignId: camp.id,
        itemId: camp.id,
        fallbackProductId: camp.target_product_id,
        fallbackBrandProfileId: camp.brand_profile_id,
        fallbackProductUrl: camp.pe_source_url || '',
        fallbackAffiliateLink: linkAffiliate,
        fallbackProductName: productName
      });

      const p = upsertContentFlowItem({
        id: cfId,
        source_type: 'bridge',
        source_campaign_id: camp.id,
        source_item_id: camp.id,
        account_name: accountName,
        video_id: videoId,
        campaign_title: camp.campaign_name || 'Product Bridge Injector',
        hook: hook.length > 100 ? hook.slice(0, 100) + '...' : hook,
        nama_produk: lineage.nama_produk,
        link_affiliate: lineage.link_affiliate,
        link_produk: lineage.link_produk,
        caption: caption,
        production_date: camp.created_at || new Date().toISOString().split('T')[0],
        url_asset: camp.clip2_video_path || '',
        drive_link: '',
        nextcloud_url: camp.clip2_video_path || '',
        pipeline_status: camp.status === 'completed' ? 'Completed' : 'In Production',
        brand_profile_id: lineage.brand_profile_id,
        brand_product_id: lineage.brand_product_id,
        product_id: lineage.product_id,
        affiliate_source: lineage.affiliate_source,
        affiliate_status: lineage.affiliate_status,
        affiliate_resolved_at: lineage.affiliate_resolved_at
      });
      safePush(p, cfId);
      totalIngested++;
    }
  } catch (err) {
    console.error('[ContentFlow Sync] Error scanning Single Bridge Injector:', err);
  }

  // 6. Scan Multiplier Lab Tasks
  try {
    let whereClause = 'WHERE t.tenant_id = ?';
    const queryParams = [tenantId];
    if (targetCampaignId) {
      whereClause = 'WHERE t.tenant_id = ? AND t.batch_id = ?';
      queryParams.push(targetCampaignId);
    }

    let brandProfilesList = [];
    try {
      brandProfilesList = await db.prepare('SELECT id, brand_name, nextcloud_parent_folder, drive_parent_folder FROM brand_profiles WHERE tenant_id = ?').all(tenantId);
    } catch (_) {}

    const multiplierTasks = await db.prepare(`
      SELECT t.*, pe.product_name AS pe_product_name, pe.source_url AS pe_source_url, pe.affiliate_link AS pe_affiliate_link
      FROM re_multiplier_tasks t
      LEFT JOIN product_extractions pe ON t.target_product_id = pe.id
      ${whereClause}
      ORDER BY t.id ASC
    `).all(...queryParams);

    for (const item of multiplierTasks) {
      const cfId = `multiplier_${item.id}`;

      // Pastikan HANYA item yang berstatus 'completed' (dan memiliki video final) yang di-ingest ke ContentFlow (selaras dengan Pilar Campaign)
      if (item.status !== 'completed' || (!item.ffmpeg_output_path && !item.nextcloud_video_url)) {
        await db.prepare('DELETE FROM content_flow_items WHERE id = ? OR source_item_id = ?').run(cfId, String(item.id));
        continue;
      }

      if (!campaignSeqCounters[item.batch_id]) {
        campaignSeqCounters[item.batch_id] = 1;
      }
      const seqNum = campaignSeqCounters[item.batch_id]++;

      let audioConfig = {};
      try { audioConfig = JSON.parse(item.audio_config_json || '{}'); } catch (_) {}
      let bridgingConfig = {};
      try { bridgingConfig = JSON.parse(item.bridging_config_json || '{}'); } catch (_) {}

      // Deteksi brand profile dari nextcloudParentFolder, audio_config, atau bridging_config
      let detectedBrand = null;
      const targetFolder = (audioConfig.nextcloudParentFolder || audioConfig.nextcloud_parent_folder || '').toLowerCase();
      const explicitBrandId = bridgingConfig.brand_profile_id || audioConfig.brand_profile_id || null;
      const explicitBrandName = (bridgingConfig.brand_name || audioConfig.brand_name || audioConfig.account_name || '').toLowerCase();

      if (brandProfilesList && brandProfilesList.length > 0) {
        if (explicitBrandId) {
          detectedBrand = brandProfilesList.find(bp => bp.id === explicitBrandId);
        }
        if (!detectedBrand && explicitBrandName) {
          detectedBrand = brandProfilesList.find(bp => bp.brand_name && bp.brand_name.toLowerCase() === explicitBrandName);
        }
        if (!detectedBrand && targetFolder) {
          detectedBrand = brandProfilesList.find(bp => bp.brand_name && targetFolder.includes(bp.brand_name.toLowerCase()));
        }
      }

      const rawAccount = item.account_name || (detectedBrand ? detectedBrand.brand_name : null) || bridgingConfig.account_name || bridgingConfig.brandName || audioConfig.accountName || 'umum';
      const accountName = String(rawAccount).toLowerCase().trim();
      const brandProfileId = item.brand_profile_id || (detectedBrand ? detectedBrand.id : null) || bridgingConfig.brand_profile_id || audioConfig.brandProfileId || null;
      const productName = item.pe_product_name || (bridgingConfig.manualProductName || 'Umum');
      const linkAffiliate = item.affiliate_url || item.pe_affiliate_link || '';
      const productUrl = item.target_product_url || item.pe_source_url || '';

      const lineage = await resolveLineageAndAffiliate({
        db,
        tenantId,
        sourceType: 'multiplier',
        campaignId: item.batch_id,
        itemId: item.id,
        fallbackProductId: item.target_product_id,
        fallbackBrandProfileId: brandProfileId,
        fallbackProductUrl: productUrl,
        fallbackAffiliateLink: linkAffiliate,
        fallbackProductName: productName
      });

      const ytTitle = item.yt_title || '';
      const hookTitle = ytTitle || bridgingConfig.angleTitle || bridgingConfig.editorialTopic || `Multiplier Lab Item #${item.id}`;
      const campaignTitle = item.campaign_name || bridgingConfig.campaign_name || audioConfig.campaignName || (bridgingConfig.editorialTopic ? `Multiplier - ${bridgingConfig.editorialTopic}` : `Multiplier Lab - ${item.batch_id.slice(-6)}`);
      const isRecipe = item.generate_recipe === 1 || Boolean(bridgingConfig.generate_recipe);

      // Standardisasi Video ID: <account>_mul_<campaign_hash>_<sequence>
      const videoId = getOrGenerateVideoId(cfId, null, accountName, 'mul', item.batch_id, seqNum);

      const p = upsertContentFlowItem({
        id: cfId,
        source_type: 'multiplier',
        source_campaign_id: item.batch_id,
        source_item_id: item.id,
        account_name: accountName,
        video_id: videoId,
        campaign_title: campaignTitle,
        hook: hookTitle,
        nama_produk: lineage.nama_produk,
        link_affiliate: lineage.link_affiliate,
        link_produk: lineage.link_produk,
        caption: item.new_caption || `Multiplier Lab video for ${productName}`,
        production_date: item.created_at || new Date().toISOString().split('T')[0],
        url_asset: item.ffmpeg_output_path || item.nextcloud_video_url || '',
        drive_link: item.nextcloud_folder_url || item.nextcloud_video_url || '',
        nextcloud_url: item.nextcloud_video_url || item.nextcloud_folder_url || item.ffmpeg_output_path || '',
        pipeline_status: 'Completed',
        brand_profile_id: lineage.brand_profile_id,
        brand_product_id: lineage.brand_product_id,
        product_id: lineage.product_id,
        affiliate_source: lineage.affiliate_source,
        affiliate_status: lineage.affiliate_status,
        affiliate_resolved_at: lineage.affiliate_resolved_at,
        recipe_text_markdown: isRecipe ? item.new_caption : null,
        recipe_text_plain: isRecipe ? item.new_caption : null,
        recipe_payload_json: null,
        social_media_package_json: bridgingConfig.social_media_package 
          ? JSON.stringify(bridgingConfig.social_media_package) 
          : (ytTitle || item.new_caption ? JSON.stringify({ 
              title: ytTitle || hookTitle, 
              caption: item.new_caption,
              caption_facebook: lineage.link_affiliate ? `${item.new_caption}\n\n🛒 Rekomendasi Bahan/Produk Resmi:\nBeli ${lineage.nama_produk || 'produk'} di Shopee kami:\n${lineage.link_affiliate}` : item.new_caption,
              caption_bio: `${item.new_caption}\n\n👉 Info Bahan/Produk:\nBahan & produk rekomendasi yang mimin pakai bisa kamu cek di Link di Bio ya! ✨`,
              caption_tiktok: sanitizeAndFormatTikTokCaption({ caption: item.new_caption }).caption
            }) : null),
        content_kind: isRecipe ? 'recipe' : 'generic',
        recipe_revision: 1
      });
      safePush(p, cfId);
      totalIngested++;
    }
  } catch (err) {
    console.error('[ContentFlow Sync] Error scanning Multiplier Lab Tasks:', err);
  }

  // 7. Scan Recipe Labs Campaigns
  try {
    let recipeWhereClause = '';
    const recipeQueryParams = [];
    if (targetCampaignId) {
      recipeWhereClause = 'WHERE rc.id = ?';
      recipeQueryParams.push(targetCampaignId);
    }

    const recipeRows = await db.prepare(`
      SELECT ri.*, rc.category, rc.custom_category, rc.visual_style, rc.nextcloud_parent_folder,
             rc.nextcloud_folder_url, rc.brand_profile_id, rc.campaign_type, rc.config_json,
             bp.brand_name, bp.brand_name AS bp_account_name
      FROM recipe_items ri
      JOIN recipe_campaigns rc ON ri.campaign_id = rc.id
      LEFT JOIN brand_profiles bp ON rc.brand_profile_id = bp.id
      ${recipeWhereClause}
      ORDER BY ri.created_at ASC
    `).all(...recipeQueryParams);

    for (const item of (recipeRows || [])) {
      // Hanya sinkronkan item yang sudah selesai atau memiliki gambar/grid/teks markdown
      if (item.status !== 'completed' && !item.img_grid_path && !item.recipe_markdown_text) continue;

      const cfId = `cf_rec_${item.id}`;
      let config = {};
      try { if (item.config_json) config = JSON.parse(item.config_json); } catch (_) {}

      const accountName = item.bp_account_name || item.brand_name || config.brand_account || 'Recipe Labs';
      const seqNum = (campaignSeqCounters[item.campaign_id] = (campaignSeqCounters[item.campaign_id] || 0) + 1);
      const videoId = getOrGenerateVideoId(cfId, null, accountName, 'recipe', item.campaign_id, seqNum);

      const nextcloudUrl = item.nextcloud_folder_url || (item.img_grid_path ? `${item.img_grid_path}` : `/uploads/recipes/${item.campaign_id}/${item.id}/05_GRID_POSTER.jpg`);
      const urlAsset = item.img_grid_path || nextcloudUrl;
      const campaignTitle = config.campaign_name || `${item.category || 'Resep'}: ${item.recipe_title || 'Recipe Labs'}`;
      const hook = item.recipe_title || 'Resep Kuliner Pilihan';

      let parsedSeo = {};
      try {
        if (item.seo_data_json) {
          parsedSeo = typeof item.seo_data_json === 'string' ? JSON.parse(item.seo_data_json) : item.seo_data_json;
        }
      } catch (_) {}
      const socialPkg = parsedSeo?.social_media_package || (parsedSeo?.caption ? parsedSeo : null);
      const caption = socialPkg?.caption_facebook || socialPkg?.caption || item.recipe_markdown_text || item.recipe_title || '';

      const p = upsertContentFlowItem({
        id: cfId,
        source_type: 'recipe',
        source_campaign_id: item.campaign_id,
        source_item_id: item.id,
        account_name: accountName,
        video_id: videoId,
        campaign_title: campaignTitle,
        hook: hook,
        nama_produk: item.recipe_title || 'Resep Kuliner',
        link_affiliate: '',
        link_produk: '',
        caption: caption,
        production_date: item.created_at,
        url_asset: urlAsset,
        drive_link: '',
        nextcloud_url: nextcloudUrl,
        pipeline_status: item.status === 'completed' ? 'Completed' : 'In Production',
        brand_profile_id: item.brand_profile_id || null,
        brand_product_id: null,
        product_id: null,
        affiliate_source: 'none',
        affiliate_status: 'none',
        affiliate_resolved_at: new Date().toISOString(),
        recipe_text_markdown: item.recipe_markdown_text || null,
        recipe_text_plain: item.recipe_markdown_text || null,
        recipe_payload_json: item.t2i_prompts_json || null,
        social_media_package_json: socialPkg ? JSON.stringify(socialPkg) : (item.seo_data_json || (item.recipe_title ? JSON.stringify({ title: item.recipe_title, caption }) : null)),
        content_kind: 'recipe',
        recipe_revision: 1
      });
      safePush(p, cfId);
      totalIngested++;
    }
  } catch (err) {
    console.error('[ContentFlow Sync] Error scanning Recipe Labs campaigns:', err);
  }

  await Promise.allSettled(promises);
  return totalIngested;
}

export async function syncRecipeCampaignToContentFlow(campaignId, targetItemId = null) {
  await scanAndSyncExistingCampaigns(campaignId);
  const db = getDb();
  let query = "SELECT * FROM content_flow_items WHERE source_campaign_id = ? AND source_type = 'recipe'";
  const params = [campaignId];
  if (targetItemId) {
    query += " AND source_item_id = ?";
    params.push(targetItemId);
  }
  const cfItems = await db.prepare(query).all(...params);

  if (!cfItems || cfItems.length === 0) {
    throw new Error('Tidak ada data resep yang siap disinkronkan ke ContentFlow.');
  }

  const { sendToContentFlow, getContentFlowApiKey } = await import('./contentflow-client.js');
  const apiKey = getContentFlowApiKey();
  if (!apiKey) {
    console.log(`✅ [ContentFlow Sync] Integrated ${cfItems.length} recipe item(s) via Internal Direct Sync (Satu Atap).`);
    return {
      success: true,
      campaign_id: campaignId,
      synced_count: cfItems.length,
      mode: 'internal_direct_sync'
    };
  }

  const payload = cfItems.map(item => ({
    account_name: item.account_name,
    video_id: item.video_id,
    hook: item.hook,
    nama_produk: item.nama_produk,
    link_affiliate: item.link_affiliate,
    link_produk: item.link_produk,
    url_asset: item.url_asset,
    caption: item.caption,
    pipeline_status: item.pipeline_status,
    production_date: item.production_date
  }));

  const res = await sendToContentFlow(payload);
  return {
    success: true,
    campaign_id: campaignId,
    synced_count: payload.length,
    response: res.data
  };
}

export async function syncBridgeCampaignToContentFlow(campaignId) {
  await scanAndSyncExistingCampaigns(campaignId);
  const db = getDb();
  const cfItems = await db.prepare("SELECT * FROM content_flow_items WHERE source_campaign_id = ? AND pipeline_status = 'Completed'").all(campaignId);
  
  if (!cfItems || cfItems.length === 0) {
    throw new Error('Tidak ada data video selesai (Completed) yang siap disinkronkan ke ContentFlow.');
  }

  const { sendToContentFlow, getContentFlowApiKey } = await import('./contentflow-client.js');
  const apiKey = getContentFlowApiKey();
  if (!apiKey) {
    console.log(`✅ [ContentFlow Sync] Integrated ${cfItems.length} item(s) via Internal Direct Sync (Satu Atap).`);
    return {
      success: true,
      campaign_id: campaignId,
      synced_count: cfItems.length,
      mode: 'internal_direct_sync'
    };
  }

  const payload = cfItems.map(item => ({
    account_name: item.account_name,
    video_id: item.video_id,
    hook: item.hook,
    nama_produk: item.nama_produk,
    link_affiliate: item.link_affiliate,
    link_produk: item.link_produk,
    url_asset: item.url_asset,
    caption: item.caption,
    pipeline_status: item.pipeline_status,
    production_date: item.production_date
  }));

  const res = await sendToContentFlow(payload);
  return {
    success: true,
    campaign_id: campaignId,
    synced_count: payload.length,
    response: res.data
  };
}

export async function syncCampaignToContentFlow(campaignId) {
  return await syncBridgeCampaignToContentFlow(campaignId);
}
