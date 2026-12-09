import { generateImage, generateProductPhotoWithOpenAI, getTaskStatus, getFileUrl, normalizeGlabsImageModel } from '../webhook-client.js';
import { getSetting } from '../db.js';

export const DEFAULT_PRODUCT_PHOTO_GLABS_MODEL = 'nano_banana_2';

export function resolveProductPhotoGlabsModel(rawModel) {
  const clean = typeof rawModel === 'string' ? rawModel.trim() : '';
  return normalizeGlabsImageModel(clean || DEFAULT_PRODUCT_PHOTO_GLABS_MODEL);
}

export async function generateWithGlabs({ referenceImage, prompt, tenantId, engine = null }, deps = {}) {
  if (engine === 'gpt_image_2') {
    const gptFn = deps.generateProductPhotoWithOpenAIFn || generateProductPhotoWithOpenAI;
    const response = await gptFn({ referenceImage, prompt });
    if (!response?.task_id) throw new Error('G-Labs (GPT) tidak mengembalikan task_id');
    return { mode: 'async', provider: 'glabs', model: 'gpt_image_2', taskId: response.task_id };
  }

  const getSettingFn = deps.getSettingFn || getSetting;
  const generateImageFn = deps.generateImageFn || generateImage;
  let rawModel = null;
  try {
    // Sengaja tidak jatuh ke webhook_image_model agar foto produk tetap memakai model non-Pro yang stabil.
    rawModel = await getSettingFn('product_photo_glabs_model');
  } catch (e) {}
  const model = resolveProductPhotoGlabsModel(rawModel);

  const response = await generateImageFn({
    prompt,
    model,
    aspect_ratio: '1:1',
    reference_images: referenceImage ? [referenceImage] : undefined,
    fallbackOnReject: true
  });

  if (!response?.task_id) throw new Error('G-Labs tidak mengembalikan task_id');
  return {
    mode: 'async',
    provider: 'glabs',
    model: response?.effective_model || model,
    taskId: response.task_id
  };
}

export async function pollGlabsPhotoTask(taskId) {
  const statusResult = await getTaskStatus(taskId);
  const status = (statusResult?.status || '').toLowerCase();
  
  if (status === 'completed') {
    const files = statusResult.results || statusResult.files || [];
    let imageFile = files.find(f => /\.(png|jpe?g|webp)$/i.test(f)) || files[0];
    
    if (!imageFile) throw new Error('G-Labs task selesai tapi tidak ada file gambar');
    
    if (imageFile.startsWith('http://') || imageFile.startsWith('https://')) {
      imageFile = imageFile.split('/').pop();
    }
    
    const downloadUrl = getFileUrl(imageFile, taskId);
    const res = await fetch(downloadUrl);
    
    if (!res.ok) throw new Error(`Gagal download dari G-Labs: ${res.status}`);
    
    const imageBuffer = Buffer.from(await res.arrayBuffer());
    const mimeType = res.headers.get('content-type') || 'image/png';
    return { completed: true, imageBuffer, mimeType };
  }
  
  if (status === 'failed') {
    return {
      completed: false,
      failed: true,
      error: statusResult?.error || statusResult?.error_detail || 'G-Labs task gagal'
    };
  }
  
  return { completed: false, failed: false };
}
