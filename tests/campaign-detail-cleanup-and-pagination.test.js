process.env.DISABLE_AUTO_MIGRATIONS = 'true';

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('Detail pages remove the 4 obsolete configuration accordions while keeping Pillar Finishing Pass Override', () => {
  const removedTitles = [
    'Info Konfigurasi Basic Creative Strategy',
    'Info Konfigurasi Aesthetics & Visual Settings',
    'Info Konfigurasi Product Bridging Settings',
    'Info Konfigurasi Visual Identity'
  ];

  const files = [
    'app/multiplier-lab/[id]/page.js',
    'app/re-campaigns/[id]/page.js',
    'app/pillar-campaigns/[id]/page.js'
  ];

  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const title of removedTitles) {
      assert.equal(src.includes(title), false, `${rel} should not contain "${title}"`);
    }
  }

  const pillarSrc = fs.readFileSync(path.join(ROOT, 'app/pillar-campaigns/[id]/page.js'), 'utf8');
  assert.equal(
    pillarSrc.includes('Finishing Pass Override &amp; Live Preview'),
    true,
    'app/pillar-campaigns/[id]/page.js must keep Finishing Pass Override & Live Preview'
  );
});

test('Multiplier and Pillar list views implement paginated infinite scroll, status filter, and search box', () => {
  const mulForm = fs.readFileSync(path.join(ROOT, 'app/components/campaign-forms/MultiplierConfigurationForm.js'), 'utf8');
  const pillarPage = fs.readFileSync(path.join(ROOT, 'app/pillar-campaigns/page.js'), 'utf8');

  for (const [label, src] of [['MultiplierConfigurationForm.js', mulForm], ['app/pillar-campaigns/page.js', pillarPage]]) {
    assert.equal(src.includes('IntersectionObserver'), true, `${label} should use IntersectionObserver`);
    assert.equal(src.includes('value="failed"'), true, `${label} should include failed status filter`);
    assert.equal(src.includes('value="completed"'), true, `${label} should include completed status filter`);
    assert.equal(src.includes('Cari nama atau ID kampanye...'), true, `${label} should include campaign search input`);
  }

  assert.equal(mulForm.includes("mode: 'summary'"), true, 'Multiplier list should request summary mode');
  assert.equal(pillarPage.includes('ensureProductsLoaded'), true, 'Pillar page should lazy-load /api/product-agent');
});

test('DB pagination helpers return valid paginated summary shapes on dev schema', async () => {
  const { tenantContext } = await import('../lib/tenant-context.js');
  const {
    listMultiplierCampaignSummaries,
    listPillarCampaignsPaginated,
    getPillarCampaignStatsMap
  } = await import('../lib/db.js');

  await tenantContext.run('default_tenant', async () => {
    const m1 = await listMultiplierCampaignSummaries({ limit: 5, offset: 0, brandId: 'all', status: 'all', q: '' });
    assert.ok(Array.isArray(m1.campaigns));
    assert.ok(m1.campaigns.length <= 5);
    assert.equal(typeof m1.total, 'number');
    assert.equal(typeof m1.hasMore, 'boolean');

    if (m1.total > 5) {
      const m2 = await listMultiplierCampaignSummaries({ limit: 5, offset: 5, brandId: 'all', status: 'all', q: '' });
      const ids1 = new Set(m1.campaigns.map(c => c.id));
      for (const c of m2.campaigns) {
        assert.equal(ids1.has(c.id), false, 'Page 2 multiplier batches should not overlap page 1');
      }
    }

    const mFailed = await listMultiplierCampaignSummaries({ limit: 10, offset: 0, brandId: 'all', status: 'failed', q: '' });
    for (const c of mFailed.campaigns) {
      assert.ok(c.status === 'failed' || (c.stats?.failed || 0) > 0);
    }

    const p1 = await listPillarCampaignsPaginated({ limit: 5, offset: 0, brandId: 'all', status: 'all', q: '' });
    assert.ok(Array.isArray(p1.campaigns));
    assert.ok(p1.campaigns.length <= 5);
    assert.equal(typeof p1.total, 'number');
    const statsMap = await getPillarCampaignStatsMap(p1.campaigns.map(c => c.id));
    assert.equal(typeof statsMap, 'object');
  });
});

test.after(() => {
  setTimeout(() => process.exit(0), 50);
});
