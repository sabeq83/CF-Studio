import { NextResponse } from 'next/server.js';

const ALLOWED_EXTENSION_ORIGIN_RE = /^chrome-extension:\/\/[a-p]{32}$/i;
const ALLOWED_STUDIO_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
const ALLOWED_CF_DOMAIN_RE = /^https:\/\/([a-z0-9-]+\.)?contentflow\.(id|ai)(:\d+)?$/i;

export function isAllowedExtensionBridgeOrigin(origin) {
  const value = String(origin || '').trim();
  if (!value) return false;
  return (
    ALLOWED_EXTENSION_ORIGIN_RE.test(value) ||
    ALLOWED_STUDIO_ORIGIN_RE.test(value) ||
    ALLOWED_CF_DOMAIN_RE.test(value)
  );
}

export function buildResearchCorsHeaders(request) {
  const origin = request?.headers?.get('origin') || '';
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
  if (isAllowedExtensionBridgeOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function jsonWithResearchCors(request, body, init = {}) {
  const corsHeaders = buildResearchCorsHeaders(request);
  return NextResponse.json(body, {
    ...init,
    headers: {
      ...corsHeaders,
      ...(init.headers || {})
    }
  });
}

export function handleResearchCorsPreflight(request) {
  const corsHeaders = buildResearchCorsHeaders(request);
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders
  });
}
