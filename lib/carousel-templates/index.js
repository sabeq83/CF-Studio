/**
 * Global Carousel Layout Template Registry (Layer 1).
 * Reusable across all tenants and brands; pairs with per-brand Carousel Identity (Layer 2).
 */

import architecturalEditorialV1 from './architectural-editorial-v1.js';

const TEMPLATE_REGISTRY = new Map([
  [architecturalEditorialV1.meta.key, architecturalEditorialV1]
]);

export function listCarouselTemplates() {
  return Array.from(TEMPLATE_REGISTRY.values()).map((tpl) => tpl.meta);
}

export function getCarouselTemplate(templateKey) {
  const key = String(templateKey || 'architectural_editorial_v1').trim();
  const tpl = TEMPLATE_REGISTRY.get(key);
  if (!tpl) {
    const err = new Error(
      `Carousel layout template "${key}" tidak ditemukan. Template tersedia: ${Array.from(TEMPLATE_REGISTRY.keys()).join(', ')}`
    );
    err.code = 'CAROUSEL_TEMPLATE_NOT_FOUND';
    err.status = 404;
    throw err;
  }
  return tpl;
}
