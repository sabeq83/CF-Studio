/**
 * Default palettes, claim-guard phrases, and initial PT GIM Carousel Identity seeds.
 * Extracted from official master logos (PALET-WARNA-PT-GIM.md) and verified WCAG AA (>= 4.5:1).
 */

export const PT_GIM_TENANT_ID = 'tnt_pt-gim-sosmed_62d0d9';

export const DEFAULT_CAROUSEL_LAYOUT_KEY = 'architectural_editorial_v1';

export const PT_GIM_FORBIDDEN_PHRASES = [
  'kedap 100%',
  '100% kedap',
  'kedap total',
  'pasti senyap',
  'pasti dingin',
  'dijamin',
  'hemat listrik 50',
  'turun 10 derajat',
  '100%'
];

export const DEFAULT_CAROUSEL_PALETTE = {
  dark_bg: '#0F2F56',
  dark_surface: '#184170',
  dark_border: '#2A588C',
  dark_accent: '#87E5D4',
  dark_accent_2: '#0B959B',
  dark_accent_ink: '#0A223F',
  paper_bg: '#F4FAF9',
  card_bg: '#FFFFFF',
  ink: '#0F2F56',
  muted: '#34516E',
  line: '#C7DDD9',
  light_accent: '#076F74',
  light_accent_2: '#0B959B',
  light_accent_soft: '#E3F7F3',
  warn_bg: '#FEF2F2',
  warn_ink: '#991B1B',
  ok_bg: '#E3F7F3',
  ok_ink: '#076F74',
  stripe_1: '#87E5D4',
  stripe_2: '#0B959B',
  stripe_3: '#0F2F56'
};

export const PT_GIM_CAROUSEL_IDENTITY_SEEDS = [
  {
    id: 'ci_seed_ruang_akustik_v2',
    tenant_id: PT_GIM_TENANT_ID,
    brand_id: 'd3eae712-7f86-4e1b-b117-edc9feaf4665',
    identity_key: 'ruang_akustik_id_v2',
    label: 'RUANG AKUSTIK ID',
    logo_url: '/assets/carousel-logos/logo-ruang-akustik.png',
    default_layout_key: DEFAULT_CAROUSEL_LAYOUT_KEY,
    config_json: {
      brand_name: 'RUANG AKUSTIK ID',
      tagline: 'Tenang Itu Bisa Dirancang',
      entity: 'PT Global Isolasi Mandiri',
      location: 'Gudang Sidoarjo · Kirim Seluruh Indonesia',
      default_cta_title: 'Konsultasi Gratis via WA di Bio',
      default_cta_sub: 'Diskusikan kebutuhan material akustik dan proyek Anda bersama tim PT GIM.',
      logo_tile_mode: 'white_emblem_tile',
      ribbon_colors: ['#87E5D4', '#0B959B', '#0F2F56'],
      typography: {
        display: '"Helvetica Neue", "Avenir Next", Arial, sans-serif',
        body: '"Avenir Next", "Helvetica Neue", Arial, sans-serif',
        mono: '"Menlo", "Monaco", monospace'
      },
      palette: { ...DEFAULT_CAROUSEL_PALETTE },
      forbidden_phrases: [...PT_GIM_FORBIDDEN_PHRASES]
    }
  },
  {
    id: 'ci_seed_solusi_thermal_v2',
    tenant_id: PT_GIM_TENANT_ID,
    brand_id: '22341d47-b091-461c-ae43-28b340675187',
    identity_key: 'solusi_thermal_id_v2',
    label: 'SOLUSI THERMAL ID',
    logo_url: '/assets/carousel-logos/logo-solusi-thermal.png',
    default_layout_key: DEFAULT_CAROUSEL_LAYOUT_KEY,
    config_json: {
      brand_name: 'SOLUSI THERMAL ID',
      tagline: 'Panas Turun, Nyaman Naik',
      entity: 'PT Global Isolasi Mandiri',
      location: 'Gudang Sidoarjo · Kirim Seluruh Indonesia',
      default_cta_title: 'Konsultasi Gratis via WA di Bio',
      default_cta_sub: 'Diskusikan kebutuhan material insulasi panas dan proyek Anda bersama tim PT GIM.',
      logo_tile_mode: 'white_emblem_tile',
      ribbon_colors: ['#FD5F0A', '#012D6C', '#0184F1'],
      typography: {
        display: '"Helvetica Neue", "Avenir Next", Arial, sans-serif',
        body: '"Avenir Next", "Helvetica Neue", Arial, sans-serif',
        mono: '"Menlo", "Monaco", monospace'
      },
      palette: {
        dark_bg: '#012D6C',
        dark_surface: '#083A82',
        dark_border: '#1B52A0',
        dark_accent: '#FD5F0A',
        dark_accent_2: '#0184F1',
        dark_accent_ink: '#011A42',
        paper_bg: '#F7F9FC',
        card_bg: '#FFFFFF',
        ink: '#012D6C',
        muted: '#334E73',
        line: '#CBD8E8',
        light_accent: '#B83E00',
        light_accent_2: '#005EB8',
        light_accent_soft: '#E6F3FF',
        warn_bg: '#FFF1E8',
        warn_ink: '#B83E00',
        ok_bg: '#E6F3FF',
        ok_ink: '#005EB8',
        stripe_1: '#FD5F0A',
        stripe_2: '#012D6C',
        stripe_3: '#0184F1'
      },
      forbidden_phrases: [...PT_GIM_FORBIDDEN_PHRASES]
    }
  }
];

export const NUTRIBAKE_FORBIDDEN_PHRASES = [
  '100%',
  'dijamin',
  'pasti kurus',
  'obat',
  'menyembuhkan',
  'bebas kalori'
];

export const LOCAL_STAGING_CAROUSEL_IDENTITY_SEEDS = [
  {
    id: 'ci_seed_nutribake_v1',
    tenant_id: 'default_tenant',
    brand_id: '940e766b-76d0-49b7-b6d5-01dfb0041d40',
    identity_key: 'nutribake_id_v1',
    label: 'NUTRIBAKE ID',
    logo_url: '/assets/carousel-logos/logo-nutribake.png',
    default_layout_key: DEFAULT_CAROUSEL_LAYOUT_KEY,
    config_json: {
      brand_name: 'NUTRIBAKE ID',
      tagline: 'Baking & Meal Prep Lebih Sehat',
      entity: 'NutriBake ID',
      location: 'Resep Praktis Harian · Bahan Mudah Ditemukan',
      default_cta_title: 'Simpan Resep & Cek Bahan di Bio',
      default_cta_sub: 'Ikuti panduan takaran dan peralatan dapur praktis dari NutriBake ID untuk menu rumahan harian.',
      logo_tile_mode: 'white_emblem_tile',
      ribbon_colors: ['#F49D07', '#B6560A', '#FDD794'],
      typography: {
        display: '"Helvetica Neue", "Avenir Next", Arial, sans-serif',
        body: '"Avenir Next", "Helvetica Neue", Arial, sans-serif',
        mono: '"Menlo", "Monaco", monospace'
      },
      palette: {
        dark_bg: '#3A1B06',
        dark_surface: '#4F260B',
        dark_border: '#733912',
        dark_accent: '#F49D07',
        dark_accent_2: '#FDD794',
        dark_accent_ink: '#261103',
        paper_bg: '#FDF9F2',
        card_bg: '#FFFFFF',
        ink: '#3A1B06',
        muted: '#633D21',
        line: '#E7D8C3',
        light_accent: '#9A4708',
        light_accent_2: '#8A4006',
        light_accent_soft: '#FEF2DC',
        warn_bg: '#FEF2F2',
        warn_ink: '#991B1B',
        ok_bg: '#FEF3DC',
        ok_ink: '#8A4006',
        stripe_1: '#F49D07',
        stripe_2: '#B6560A',
        stripe_3: '#FDD794'
      },
      forbidden_phrases: [...NUTRIBAKE_FORBIDDEN_PHRASES]
    }
  }
];

