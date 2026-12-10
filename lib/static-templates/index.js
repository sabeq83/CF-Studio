/**
 * Static Image Template Registry (Global Layouts)
 */

import { buildStaticLayoutHtml } from './ad-layouts.js';
import { STATIC_ASPECT_RATIOS, normalizeStaticAspectRatio } from './shared.js';

export const DEFAULT_STATIC_LAYOUT_KEY = 'ad_hook_mockup_hp_v1';

export const STATIC_TEMPLATES = Object.freeze({
  ad_hook_mockup_hp_v1: {
    key: 'ad_hook_mockup_hp_v1',
    label: 'Ad Hook Mockup HP v1',
    category: 'paid_ad',
    description: 'Header hook gelap dengan frame HP berisi mockup produk digital/aplikasi, badge poin utama, dan CTA bar kontras tinggi.',
    supported_aspect_ratios: ['4:5', '1:1', '9:16'],
    buildHtml: (payload, ctx) => buildStaticLayoutHtml('ad_hook_mockup_hp_v1', payload, ctx)
  },
  ad_before_after_split_v1: {
    key: 'ad_before_after_split_v1',
    label: 'Ad Before / After Split v1',
    category: 'paid_ad',
    description: 'Perbandingan dua panel (Sebelum vs Sesudah) pada latar kertas editorial untuk kontras solusi cepat.',
    supported_aspect_ratios: ['4:5', '1:1', '9:16'],
    buildHtml: (payload, ctx) => buildStaticLayoutHtml('ad_before_after_split_v1', payload, ctx)
  },
  ad_hidden_cost_card_v1: {
    key: 'ad_hidden_cost_card_v1',
    label: 'Ad Hidden Cost Card v1',
    category: 'paid_ad',
    description: 'Kartu edukasi daftar biaya/kesalahan tersembunyi bernomor 01-04 dengan kotak takeaway dan CTA bar.',
    supported_aspect_ratios: ['4:5', '1:1', '9:16'],
    buildHtml: (payload, ctx) => buildStaticLayoutHtml('ad_hidden_cost_card_v1', payload, ctx)
  },
  ad_product_spec_hero_v1: {
    key: 'ad_product_spec_hero_v1',
    label: 'Ad Product Spec Hero v1',
    category: 'paid_ad',
    description: 'Visual hero produk/jasa B2B berlatar gelap dengan panggung gambar dan grid spesifikasi 2x2.',
    supported_aspect_ratios: ['4:5', '1:1', '9:16'],
    buildHtml: (payload, ctx) => buildStaticLayoutHtml('ad_product_spec_hero_v1', payload, ctx)
  },
  post_editorial_single_v1: {
    key: 'post_editorial_single_v1',
    label: 'Post Editorial Single v1',
    category: 'organic_post',
    description: 'Post tunggal editorial bersih untuk feed/story organik dengan tipografi kuat dan daftar poin ringkas.',
    supported_aspect_ratios: ['4:5', '1:1', '9:16'],
    buildHtml: (payload, ctx) => buildStaticLayoutHtml('post_editorial_single_v1', payload, ctx)
  }
});

export function listStaticTemplates() {
  return {
    templates: Object.values(STATIC_TEMPLATES).map(t => ({
      key: t.key,
      label: t.label,
      category: t.category,
      description: t.description,
      supported_aspect_ratios: t.supported_aspect_ratios
    })),
    aspect_ratios: Object.values(STATIC_ASPECT_RATIOS)
  };
}

export function getStaticTemplate(templateKey = DEFAULT_STATIC_LAYOUT_KEY) {
  const cleanKey = String(templateKey || DEFAULT_STATIC_LAYOUT_KEY).trim();
  const tpl = STATIC_TEMPLATES[cleanKey];
  if (!tpl) {
    const err = new Error(
      `Static Layout Template "${cleanKey}" tidak ditemukan. Tersedia: ${Object.keys(STATIC_TEMPLATES).join(', ')}.`
    );
    err.code = 'STATIC_TEMPLATE_NOT_FOUND';
    err.status = 404;
    throw err;
  }
  return tpl;
}

export { normalizeStaticAspectRatio };
