export const menuKeyMap = {
  '/auto-pipeline': 'auto_pipeline',
  '/carousel-studio': 'carousel_studio',
  '/threads-labs': 'threads_labs',
  '/content-flow': 'content_flow',
  '/content-flow?view=publishing': 'content_flow',
  '/content-flow?view=analytics': 'content_flow',
  '/performance': 'content_flow',
  '/re-campaigns': 're_campaign',
  '/pillar-campaigns': 'pillar_campaign',
  '/content-planner': 'content_planner',
  '/product-radar': 'product_research',
  '/research': 'product_research',
  '/products': 'product_database',
  '/recipe-library': 'product_database',
  '/deconstruct': 'deconstruct_lab',
  '/multiplier-lab': 'multiplier_lab',
  '/recipe-labs': 'recipe_labs',
  '/recipe-exporter': 'recipe_labs',
  '/product-bridge-inject': 'product_bridging',
  '/video-studio': 'ffmpeg_studio',
  '/tts-studio': 'tts_studio',
  '/settings/brand-profiles': 'brand_profiles',
  '/settings/presets': 'operator_presets',
  '/settings/visual-identities': 'operator_presets',
  '/settings/universes': 'universe_manager',
  '/settings/users': 'admin_only',
  '/settings/tenants': 'superadmin_only',
  '/settings/mcp-access': 'superadmin_only',
  '/settings': 'system_settings'
};

export const PLANNING_SECTION_HREFS = [
  '/content-planner',
  '/product-radar',
  '/research',
  '/products',
  '/recipe-library',
  '/deconstruct',
  '/settings/presets',
  '/settings/visual-identities',
  '/settings/universes',
  '/settings/brand-profiles'
];

export const PUBLISHING_SECTION_HREFS = [
  '/content-flow',
  '/content-flow?view=publishing',
  '/content-flow?view=analytics',
  '/performance',
  '/recipe-exporter'
];

/**
 * Determine whether a sidebar item is active for the current pathname and optional ?view= query.
 */
export function isNavItemActive(itemHref, pathname, currentView = null) {
  if (!pathname || !itemHref) return false;
  const [targetPath, targetQuery] = itemHref.split('?');
  if (!targetQuery) {
    if (targetPath === '/content-flow') {
      return pathname === '/content-flow' && (!currentView || currentView === 'library');
    }
    return pathname === targetPath || (targetPath !== '/' && pathname.startsWith(`${targetPath}/`));
  }
  const targetView = new URLSearchParams(targetQuery).get('view');
  return pathname === targetPath && currentView === targetView;
}

export const navItems = [
  { label: 'Dashboard', href: '/dashboard', icon: '◈' },

  { section: 'PLANNING' },
  { label: 'Content Planner', href: '/content-planner', icon: '🗓️' },
  { label: 'Radar Produk', href: '/product-radar', icon: '📡' },
  { label: 'Product Research', href: '/research', icon: '🔍' },
  { label: 'Product Database', href: '/products', icon: '📦' },
  { label: 'Recipe Library', href: '/recipe-library', icon: '🍲' },
  { label: 'Deconstruct Lab', href: '/deconstruct', icon: '🔬' },
  { label: 'Preset Manager', href: '/settings/presets', icon: '🎛️' },
  { label: 'Visual Identity', href: '/settings/visual-identities', icon: '🎨' },
  { label: 'Universe Manager', href: '/settings/universes', icon: '🏰' },
  { label: 'Brand Profile Manager', href: '/settings/brand-profiles', icon: '🧬' },

  { section: 'WORKFLOW' },
  { label: 'Auto Pipeline', href: '/auto-pipeline', icon: '⚡' },
  { label: 'Carousel Studio', href: '/carousel-studio', icon: '🖼️' },
  { label: 'Threads Labs', href: '/threads-labs', icon: '🧵' },
  { label: 'RE Campaign', href: '/re-campaigns', icon: '🎬' },
  { label: 'Pillar Campaign', href: '/pillar-campaigns', icon: '🌱' },
  { label: 'Recipe Labs', href: '/recipe-labs', icon: '🍳' },
  { label: 'Multiplier Labs', href: '/multiplier-lab', icon: '🎛️' },
  { label: 'Product Bridging', href: '/product-bridge-inject', icon: '🎯' },

  { section: 'PUBLISHING' },
  { label: 'CF Library', href: '/content-flow', icon: '📚' },
  { label: 'CF Scheduling', href: '/content-flow?view=publishing', icon: '⏱️' },
  { label: 'CF Publishing', href: '/content-flow?view=analytics', icon: '📊' },
  { label: 'CF Performance', href: '/performance', icon: '📈' },
  { label: 'Recipe Exporter', href: '/recipe-exporter', icon: '📱' },

  { section: 'TOOLS' },
  { label: 'Video Studio', href: '/video-studio', icon: '🎞' },
  { label: 'TTS Studio', href: '/tts-studio', icon: '🎙' },

  { section: 'SYSTEM' },
  { label: 'Settings', href: '/settings', icon: '⚙' },
  { label: 'User Management', href: '/settings/users', icon: '👥', adminOnly: true },
  { label: 'Tenant Management', href: '/settings/tenants', icon: '🏢', superadminOnly: true },
  { label: 'Akses MCP & Operator', href: '/settings/mcp-access', icon: '🔑', superadminOnly: true },
];
