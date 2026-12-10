import { NextResponse } from 'next/server';
import { withTenantContext } from '@/lib/auth';
import {
  getCustomOperatorPresets,
  getOperatorPresetConfig,
  isSystemOperatorPreset,
  hydrateOperatorPresetCache,
  normalizePresetCampaignKinds,
  validateAndNormalizePresetProductBridging,
  PRESET_ALIASES
} from '@/lib/operator-presets';
import { getSetting, setSetting } from '@/lib/db';
import { parseFinishingOverrideFields } from '@/lib/finishing-template-registry';
import { parseVoOverrideFields } from '@/lib/vo-contract-registry';
import { normalizePresetConfigVideoModels } from '@/lib/words-per-clip-presets';

export const dynamic = 'force-dynamic';

function requireAdmin(user) {
  if (!user || (user.role !== 'admin' && user.role !== 'superadmin')) {
    const e = new Error('Hanya Admin tenant yang dapat mengelola preset.');
    e.status = 403;
    throw e;
  }
  return user;
}

export const GET = withTenantContext(async (_request, { params }, user) => {
  const tenantPresets = getSetting('operator_presets_json', false) || '{}';
  hydrateOperatorPresetCache(user.tenantId, tenantPresets);
  const { key } = await params;
  const preset = getOperatorPresetConfig(key, user.tenantId);
  if (!preset) {
    return NextResponse.json({ success: false, error: 'Preset tidak ditemukan.' }, { status: 404 });
  }
  return NextResponse.json({ success: true, key, preset });
});

export const PUT = withTenantContext(async (request, { params }, user) => {
  requireAdmin(user);
  const tenantPresets = getSetting('operator_presets_json', false) || '{}';
  hydrateOperatorPresetCache(user.tenantId, tenantPresets);
  const { key } = await params;
  if (isSystemOperatorPreset(key) || PRESET_ALIASES[key]) {
    return NextResponse.json(
      { success: false, error: 'Preset master sistem tidak dapat diedit langsung. Silakan clone terlebih dahulu.' },
      { status: 409 }
    );
  }
  const all = getCustomOperatorPresets(user.tenantId);
  const current = all[key];
  if (!current) {
    return NextResponse.json(
      { success: false, error: 'Preset kustom tidak ditemukan di tenant ini.' },
      { status: 404 }
    );
  }
  const body = await request.json();
  const config = body.config;
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return NextResponse.json({ success: false, error: 'Config wajib object JSON.' }, { status: 400 });
  }
  if (config.workflow && typeof config.workflow === 'object') {
    const parsedWf = parseFinishingOverrideFields(config.workflow, { allowNull: true });
    if (parsedWf.error) {
      return NextResponse.json({ success: false, error: parsedWf.error }, { status: parsedWf.status || 400 });
    }
    const parsedVo = parseVoOverrideFields(config.workflow, { allowNull: true });
    if (parsedVo.error) {
      return NextResponse.json({ success: false, error: parsedVo.error }, { status: parsedVo.status || 400 });
    }
    config.workflow = { ...config.workflow, ...parsedWf.updates, ...parsedVo.updates };
  }
  const bridgingCheck = validateAndNormalizePresetProductBridging(config);
  if (bridgingCheck.error) {
    return NextResponse.json({ success: false, error: bridgingCheck.error }, { status: 400 });
  }
  if (config.product_bridging) {
    config.product_bridging = bridgingCheck.product_bridging;
  }
  const normalizedConfig = normalizePresetConfigVideoModels(config);
  all[key] = {
    ...normalizedConfig,
    campaign_kinds: normalizePresetCampaignKinds(normalizedConfig.campaign_kinds),
    schema_version: '2',
    label: String(body.label || normalizedConfig.label || key).trim(),
    revision: Number(current.revision || 0) + 1
  };
  await setSetting('operator_presets_json', JSON.stringify(all));
  hydrateOperatorPresetCache(user.tenantId, all);
  return NextResponse.json({ success: true, preset: all[key] });
});

export const DELETE = withTenantContext(async (_request, { params }, user) => {
  requireAdmin(user);
  const tenantPresets = getSetting('operator_presets_json', false) || '{}';
  hydrateOperatorPresetCache(user.tenantId, tenantPresets);
  const { key } = await params;
  if (isSystemOperatorPreset(key) || PRESET_ALIASES[key]) {
    return NextResponse.json(
      { success: false, error: 'Preset sistem tidak dapat dihapus.' },
      { status: 409 }
    );
  }
  const all = getCustomOperatorPresets(user.tenantId);
  if (!all[key]) {
    return NextResponse.json(
      { success: false, error: 'Preset tidak ditemukan di tenant ini.' },
      { status: 404 }
    );
  }
  delete all[key];
  await setSetting('operator_presets_json', JSON.stringify(all));
  hydrateOperatorPresetCache(user.tenantId, all);
  return NextResponse.json({ success: true });
});
