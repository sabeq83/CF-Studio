import {
  DEFAULT_PRODUCT_TYPE,
  isPhysicalAffiliateType,
  normalizeProductJsonObject,
  normalizeProductType
} from './product-types.js';

export function validateSingleProductCreate(input) {
  const { product, rawPhoto, isNewUI } = input;
  const errors = {};
  let normalizedType = DEFAULT_PRODUCT_TYPE;
  try {
    normalizedType = normalizeProductType(product?.product_type);
    if (product) product.product_type = normalizedType;
  } catch (err) {
    errors.product_type = err.message;
  }
  const isAffiliate = isPhysicalAffiliateType(normalizedType);

  if (!product || !product.product_name || typeof product.product_name !== 'string' || product.product_name.length < 2 || product.product_name.length > 250) {
    errors.product_name = 'Product name must be between 2 and 250 characters';
  }
  
  const desc = product?.product_description || product?.raw_description;
  if (!desc || typeof desc !== 'string' || desc.length < 10) {
    errors.product_description = 'Product description must be at least 10 characters';
  }
  
  if (isNewUI && isAffiliate && !rawPhoto) {
    errors.raw_photo = 'Raw photo is required';
  }
  
  if (isAffiliate) {
    if (!product?.packaging_status || !['packaged', 'unpackaged'].includes(product.packaging_status)) {
      errors.packaging_status = 'Packaging status must be either "packaged" or "unpackaged"';
    }
    if (product?.packaging_status === 'packaged' && (!product.packaging_type || typeof product.packaging_type !== 'string')) {
      errors.packaging_type = 'Packaging type is required when packaged';
    }
  } else if (product && !product.packaging_status) {
    product.packaging_status = 'unpackaged';
  }

  try {
    if (product?.product_meta_json !== undefined) {
      product.product_meta_json = normalizeProductJsonObject(product.product_meta_json, 'product_meta_json');
    }
  } catch (err) {
    errors.product_meta_json = err.message;
  }
  try {
    if (product?.asset_kit_json !== undefined) {
      product.asset_kit_json = normalizeProductJsonObject(product.asset_kit_json, 'asset_kit_json');
    }
  } catch (err) {
    errors.asset_kit_json = err.message;
  }
  
  return {
    data: Object.keys(errors).length === 0 ? product : null,
    rawPhoto,
    errors
  };
}

export function validateSingleProductUpdate(input) {
  const { product, rawPhoto, regenerate } = input;
  const errors = {};
  
  if (product.product_name !== undefined) {
    if (typeof product.product_name !== 'string' || product.product_name.length < 2 || product.product_name.length > 250) {
      errors.product_name = 'Product name must be between 2 and 250 characters';
    }
  }
  
  if (product.product_description !== undefined || product.raw_description !== undefined) {
    const desc = product.product_description || product.raw_description;
    if (typeof desc !== 'string' || desc.length < 10) {
      errors.product_description = 'Product description must be at least 10 characters';
    }
  }
  
  if (product.packaging_status !== undefined) {
    if (!['packaged', 'unpackaged'].includes(product.packaging_status)) {
      errors.packaging_status = 'Packaging status must be either "packaged" or "unpackaged"';
    }
    if (product.packaging_status === 'packaged' && (!product.packaging_type || typeof product.packaging_type !== 'string')) {
      errors.packaging_type = 'Packaging type is required when packaged';
    }
  }

  // V5 Product Truth Fields (optional, normalized to trimmed string or null)
  const voTruthFields = ['cara_pakai', 'takaran_label', 'penyimpanan', 'rasa_tekstur', 'fakta_produksi'];
  for (const field of voTruthFields) {
    if (product[field] !== undefined && product[field] !== null) {
      if (typeof product[field] !== 'string') {
        errors[field] = `${field} must be a string`;
      } else {
        const trimmed = product[field].trim();
        product[field] = trimmed.length > 0 ? trimmed : null;
      }
    }
  }

  if (product.promo_role !== undefined && product.promo_role !== null && product.promo_role !== '') {
    const normalizedRole = String(product.promo_role).trim().toLowerCase();
    if (!['alat_dapur', 'bahan_resep', 'lainnya'].includes(normalizedRole)) {
      errors.promo_role = 'promo_role must be alat_dapur, bahan_resep, or lainnya';
    } else {
      product.promo_role = normalizedRole;
    }
  } else if (product.promo_role === '') {
    product.promo_role = null;
  }
  
  if (product.product_type !== undefined) {
    try {
      product.product_type = normalizeProductType(product.product_type);
    } catch (err) {
      errors.product_type = err.message;
    }
  }
  try {
    if (product.product_meta_json !== undefined) {
      product.product_meta_json = normalizeProductJsonObject(product.product_meta_json, 'product_meta_json');
    }
  } catch (err) {
    errors.product_meta_json = err.message;
  }
  try {
    if (product.asset_kit_json !== undefined) {
      product.asset_kit_json = normalizeProductJsonObject(product.asset_kit_json, 'asset_kit_json');
    }
  } catch (err) {
    errors.asset_kit_json = err.message;
  }

  return {
    data: Object.keys(errors).length === 0 ? product : null,
    rawPhoto,
    regenerate,
    errors
  };
}

export function validateProductImportRow(row, rowNumber) {
  const errors = [];
  
  if (!row.product_name || typeof row.product_name !== 'string' || row.product_name.trim() === '') {
    errors.push('product_name is required');
  }
  if (!row.product_description || typeof row.product_description !== 'string' || row.product_description.trim() === '') {
    errors.push('product_description is required');
  }
  if (!row.raw_photo_source_url || typeof row.raw_photo_source_url !== 'string' || row.raw_photo_source_url.trim() === '') {
    errors.push('raw_photo_source_url is required');
  }
  
  return {
    valid: errors.length === 0,
    errors,
    data: errors.length === 0 ? row : null
  };
}

export function validateRawProductImage(buffer, originalName = '') {
  if (!buffer || buffer.length === 0) return { valid: false, error: 'Empty file' };
  
  if (buffer.length > 20 * 1024 * 1024) {
    return { valid: false, error: 'File size exceeds 20MB' };
  }
  
  let mimeType = '';
  // Check magic bytes
  if (buffer.length >= 3 && buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
    mimeType = 'image/jpeg';
  } else if (buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
    mimeType = 'image/png';
  } else if (buffer.length >= 4 && buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46) {
    // RIFF....WEBP (offset 8 is WEBP)
    if (buffer.length >= 12 && buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50) {
      mimeType = 'image/webp';
    }
  }
  
  if (!mimeType) {
    return { valid: false, error: 'Invalid image format, only JPEG, PNG, and WebP are allowed' };
  }
  
  return { valid: true, mimeType, error: null };
}

export function parseProductMultipart(formData) {
  const productStr = formData.get('product');
  let product = {};
  if (productStr && typeof productStr === 'string') {
    try {
      product = JSON.parse(productStr);
    } catch (e) {
      // ignore or throw
    }
  }
  const rawPhoto = formData.get('raw_photo');
  return {
    product,
    rawPhoto: rawPhoto && typeof rawPhoto === 'object' ? rawPhoto : null,
    isNewUI: true
  };
}

export function parseProductUpdateRequest_multipart(formData) {
  const productStr = formData.get('product');
  let product = {};
  if (productStr && typeof productStr === 'string') {
    try {
      product = JSON.parse(productStr);
    } catch (e) {
      // ignore
    }
  }
  const rawPhoto = formData.get('raw_photo');
  const regenerate = formData.get('regenerate') === 'true';
  
  return {
    product,
    rawPhoto: rawPhoto && typeof rawPhoto === 'object' ? rawPhoto : null,
    regenerate
  };
}

export function normalizeProductUrl(urlStr) {
  if (!urlStr || typeof urlStr !== 'string') return null;
  try {
    let u = new URL(urlStr.trim());
    u.hostname = u.hostname.toLowerCase();
    u.hash = '';
    
    // Sort query params and remove utm_* and fbclid
    const params = new URLSearchParams(u.search);
    const toDelete = [];
    params.forEach((val, key) => {
      if (key.startsWith('utm_') || key === 'fbclid') {
        toDelete.push(key);
      }
    });
    toDelete.forEach(key => params.delete(key));
    params.sort();
    
    u.search = params.toString();
    let res = u.toString();
    if (res.endsWith('/')) {
      res = res.slice(0, -1);
    }
    return res;
  } catch (e) {
    return null;
  }
}
