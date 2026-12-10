import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { deleteProduct, getProductById, updateProduct } from '@/lib/product-repository';
import { isRetryableGeminiError } from '@/lib/gemini';
import { validateSingleProductUpdate, validateRawProductImage } from '@/lib/product-validation';
import { saveRawProductImage } from '@/lib/product-image-storage';
import { PROMO_ROLES } from '@/lib/blueprint-product-matcher-shared';
import { syncProductPromoRoleInMatches } from '@/lib/blueprint-product-matcher';
import {
  isPhysicalAffiliateType,
  normalizeProductJsonObject,
  normalizeProductType
} from '@/lib/product-types';
import {
  isUspEdited,
  markManualPackagingSourceIfChanged,
  markManualUspSource
} from '@/lib/product-manual-lock';

export const dynamic = 'force-dynamic';

export const GET = withTenantContext(async (req, { params }) => {
  try {
    const { id } = await params;
    const product = await getProductById(id);
    if (!product) {
      return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    }
    // Hanya proxy path lokal; jangan bungkus URL eksternal
    const urlKeys = ['photo_url', 'raw_photo_url', 'clean_photo_url', 'cleaned_photo_url', 'generated_photo_url', 'previous_clean_photo_url'];
    for (const key of urlKeys) {
      if (product[key] && !product[key].startsWith('http') && !product[key].startsWith('/api/')) {
        product[key] = `/api/v2/products/image?path=${encodeURIComponent(product[key])}`;
      }
    }
    // S9: retryable hanya untuk enrichment yang gagal karena kuota/rate limit/503 (aturan pusat isRetryableGeminiError)
    product.enrichment_retryable = product.enrichment_status === 'failed' && isRetryableGeminiError(product.enrichment_error);
    product.enrichment_retry_hint = product.enrichment_retryable ? 'Jalankan cf_enrich_product untuk mengulang' : null;
    return NextResponse.json({ success: true, data: product });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
});

export const PUT = withTenantContext(async (req, { params }) => {
  try {
    const { id } = await params;
    const tenantId = getActiveTenantId();
    const contentType = req.headers.get('content-type') || '';

    // Pastikan produk ada dan milik tenant ini
    const existing = await getProductById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    }

    // ----------------------------------------------------------------
    // Mode multipart (UI edit dengan atau tanpa replace raw photo)
    // ----------------------------------------------------------------
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const productJson = formData.get('product');
      const rawPhotoFile = formData.get('raw_photo');
      const regenerate = formData.get('regenerate') === 'true';

      if (!productJson) {
        return NextResponse.json({ success: false, error: 'Field "product" wajib ada' }, { status: 400 });
      }

      let productInput;
      try {
        productInput = JSON.parse(productJson);
      } catch {
        return NextResponse.json({ success: false, error: 'Field "product" bukan JSON valid' }, { status: 400 });
      }

      const validated = validateSingleProductUpdate({ product: productInput, rawPhoto: rawPhotoFile, regenerate });

      if (Object.keys(validated.errors).length > 0) {
        return NextResponse.json({ success: false, errors: validated.errors }, { status: 400 });
      }

      const updateData = { ...validated.data };

      // Replace raw photo jika ada file baru
      if (validated.rawPhoto) {
        const buffer = Buffer.from(await validated.rawPhoto.arrayBuffer());
        const imgValidation = validateRawProductImage(buffer, validated.rawPhoto.name || '');
        if (!imgValidation.valid) {
          return NextResponse.json({ success: false, error: imgValidation.error }, { status: 400 });
        }
        const saved = await saveRawProductImage({
          tenantId,
          productId: id,
          buffer,
          originalName: validated.rawPhoto.name || 'upload'
        });
        updateData.raw_photo_url = saved.relativePath;
        updateData.photo_url = saved.relativePath;
        updateData.raw_photo_sha256 = saved.sha256;
      }

      // Tandai stale jika identity fields berubah atau regenerate diminta
      const identityChanged = (
        (updateData.product_name && updateData.product_name !== existing.product_name) ||
        (updateData.product_description && updateData.product_description !== existing.product_description) ||
        validated.rawPhoto !== null
      );

      const effectiveType = updateData.product_type || existing.product_type || 'physical_affiliate';
      if (regenerate || identityChanged) {
        if (regenerate && isPhysicalAffiliateType(effectiveType)) {
          // User eksplisit minta regenerate: queue foto baru (khusus physical_affiliate)
          updateData.enrichment_status = 'pending';
          updateData.photo_status = 'pending';
          updateData.extraction_status = 'pending';
        } else if (isPhysicalAffiliateType(effectiveType)) {
          // Identity berubah tapi tidak minta regenerate: tandai needs_review
          updateData.enrichment_status = 'needs_review';
          // Jangan otomatis menghapus clean photo lama
        }
      }

      // packaging_status compatibility
      if (updateData.packaging_status === 'packaged') {
        updateData.is_in_packaging = 1;
      } else if (updateData.packaging_status === 'unpackaged') {
        updateData.is_in_packaging = 0;
      }

      // Pastikan allowlist field yang boleh diupdate
      const ALLOWED_UPDATE_FIELDS = new Set([
        'product_name', 'product_description', 'raw_description',
        'unique_selling_point', 'target_audience', 'pain_point_solved',
        'category', 'tags', 'source_url', 'affiliate_link',
        'raw_photo_url', 'raw_photo_sha256', 'photo_url',
        'clean_photo_url', 'cleaned_photo_url',
        'is_in_packaging', 'packaging_status', 'packaging_type', 'packaging_notes',
        'i2v_action_prompt', 't2i_prompt', 'clean_photo_t2i_prompt',
        'product_truth', 'geometric_truth', 'photo_provider',
        'cara_pakai', 'takaran_label', 'penyimpanan', 'rasa_tekstur', 'fakta_produksi',
        'enrichment_status', 'photo_status', 'extraction_status',
        'enrichment_error', 'photo_error', 'page', 'promo_role',
        'product_type', 'product_meta_json', 'asset_kit_json'
      ]);

      const filteredUpdate = {};
      for (const [k, v] of Object.entries(updateData)) {
        if (ALLOWED_UPDATE_FIELDS.has(k)) filteredUpdate[k] = v;
      }
      filteredUpdate.i2v_action_prompt = null;
      filteredUpdate.t2i_prompt = null;
      const manualRawJson = markManualPackagingSourceIfChanged(existing, filteredUpdate);
      if (manualRawJson) {
        filteredUpdate.raw_response = manualRawJson;
      }
      if (isUspEdited(existing, filteredUpdate)) {
        filteredUpdate.raw_response = markManualUspSource(filteredUpdate.raw_response ?? existing?.raw_response);
      }

      const updated = await updateProduct(id, filteredUpdate);
      if (!updated) {
        return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
      }
      if (filteredUpdate.promo_role !== undefined) {
        await syncProductPromoRoleInMatches(tenantId, updated).catch(() => {});
      }
      return NextResponse.json({ success: true, message: 'Product updated', data: updated });
    }

    // ----------------------------------------------------------------
    // Mode JSON (update ringan atau integrasi legacy)
    // ----------------------------------------------------------------
    const body = await req.json();

    const allowedKeys = [
      'product_name', 'product_description', 'unique_selling_point',
      'target_audience', 'pain_point_solved', 'key_visuals_extracted',
      'category', 'tags', 'photo_url', 'source_url', 'affiliate_link',
      'raw_description', 'raw_photo_url', 'clean_photo_url', 'cleaned_photo_url',
      'generated_photo_url', 'active_photo', 'is_in_packaging', 'packaging_status',
      'packaging_type', 'packaging_notes', 'i2v_action_prompt', 't2i_prompt',
      'clean_photo_t2i_prompt', 'product_truth', 'geometric_truth',
      'cara_pakai', 'takaran_label', 'penyimpanan', 'rasa_tekstur', 'fakta_produksi',
      'enrichment_status', 'photo_status', 'photo_provider', 'photo_task_id',
      'enrichment_error', 'photo_error', 'page', 'promo_role',
      'product_type', 'product_meta_json', 'asset_kit_json'
    ];

    const updateData = {};
    for (const key of allowedKeys) {
      if (body[key] !== undefined) {
        updateData[key] = body[key];
      }
    }

    if (updateData.product_type !== undefined) {
      updateData.product_type = normalizeProductType(updateData.product_type);
      if (!isPhysicalAffiliateType(updateData.product_type) && body.photo_status === undefined) {
        updateData.photo_status = 'approved';
      }
    }
    if (updateData.product_meta_json !== undefined) {
      updateData.product_meta_json = normalizeProductJsonObject(updateData.product_meta_json, 'product_meta_json');
    }
    if (updateData.asset_kit_json !== undefined) {
      updateData.asset_kit_json = normalizeProductJsonObject(updateData.asset_kit_json, 'asset_kit_json');
    }

    if (updateData.promo_role !== undefined) {
      if (updateData.promo_role === null || updateData.promo_role === '') {
        updateData.promo_role = null;
      } else {
        const normalizedRole = String(updateData.promo_role).trim().toLowerCase();
        if (!PROMO_ROLES.includes(normalizedRole)) {
          return NextResponse.json({
            success: false,
            error: 'promo_role hanya menerima "alat_dapur", "bahan_resep", atau "lainnya"'
          }, { status: 400 });
        }
        updateData.promo_role = normalizedRole;
      }
    }

    // active_photo validation (only clean_photo_url | raw_photo_url)
    if (updateData.active_photo !== undefined) {
      const normalized = String(updateData.active_photo).trim().toLowerCase();
      if (normalized !== 'clean_photo_url' && normalized !== 'raw_photo_url') {
        return NextResponse.json({
          success: false,
          error: 'active_photo hanya menerima nilai "clean_photo_url" atau "raw_photo_url"'
        }, { status: 400 });
      }
      updateData.active_photo = normalized;
    }

    // packaging compatibility
    if (updateData.packaging_status === 'packaged') updateData.is_in_packaging = 1;
    else if (updateData.packaging_status === 'unpackaged') updateData.is_in_packaging = 0;

    updateData.i2v_action_prompt = null;
    updateData.t2i_prompt = null;
    const manualRawJson = markManualPackagingSourceIfChanged(existing, updateData);
    if (manualRawJson) {
      updateData.raw_response = manualRawJson;
    }
    if (isUspEdited(existing, updateData) || body.usp_approved === true) {
      updateData.raw_response = markManualUspSource(updateData.raw_response ?? existing?.raw_response);
    }

    const updated = await updateProduct(id, updateData);
    if (!updated) return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    if (updateData.promo_role !== undefined) {
      await syncProductPromoRoleInMatches(tenantId, updated).catch(() => {});
    }
    return NextResponse.json({ success: true, message: 'Product updated', data: updated });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
});

export const DELETE = withTenantContext(async (req, { params }) => {
  try {
    const { id } = await params;
    const deleted = await deleteProduct(id);
    if (!deleted) return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    return NextResponse.json({ success: true, message: 'Product deleted' });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status || 500 });
  }
});
