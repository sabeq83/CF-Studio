import { NextResponse } from 'next/server';
import { withProductResearchAccess } from '@/lib/auth';
import { getActiveTenantId } from '@/lib/tenant-context';
import { updateResearchItemPhoto } from '@/lib/research-batch-service';
import { decodeResearchBase64Image } from '@/lib/product-research-image-storage';

export const dynamic = 'force-dynamic';

export const POST = withProductResearchAccess(async (request, { params }) => {
  try {
    const { id, itemId } = await params;
    const tenantId = getActiveTenantId();
    const contentType = request.headers.get('content-type') || '';

    let source = null;
    let galleryIndex = null;
    let uploadBuffer = null;
    let studioMode = null;
    let studioPromptNote;
    let included;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      source = formData.get('source') || (formData.get('file') || formData.get('photo') ? 'upload' : null);
      const rawIdx = formData.get('gallery_index') ?? formData.get('galleryIndex');
      if (rawIdx !== null && rawIdx !== '') galleryIndex = Number(rawIdx);
      const file = formData.get('file') || formData.get('photo');
      if (file && typeof file.arrayBuffer === 'function') {
        uploadBuffer = Buffer.from(await file.arrayBuffer());
      }
      if (formData.has('studio_mode')) studioMode = String(formData.get('studio_mode') || '');
      if (formData.has('studio_prompt_note')) studioPromptNote = String(formData.get('studio_prompt_note') || '');
      if (formData.has('included')) included = formData.get('included') === 'true';
    } else {
      const body = await request.json();
      source = body.source || (body.photo_base64 ? 'upload' : null);
      galleryIndex = body.gallery_index ?? body.galleryIndex ?? null;
      if (body.photo_base64) {
        uploadBuffer = decodeResearchBase64Image(body.photo_base64).buffer;
      }
      if (body.studio_mode !== undefined) studioMode = body.studio_mode;
      if (body.studio_prompt_note !== undefined) studioPromptNote = body.studio_prompt_note;
      if (body.included !== undefined) included = body.included;
    }

    const item = await updateResearchItemPhoto({
      batchId: id,
      itemId,
      tenantId,
      source,
      galleryIndex,
      uploadBuffer,
      studioMode,
      studioPromptNote,
      included
    });

    return NextResponse.json({ success: true, item });
  } catch (err) {
    return NextResponse.json(
      { success: false, code: err.code || 'UPDATE_ITEM_PHOTO_FAILED', error: err.message },
      { status: err.status || 500 }
    );
  }
});
