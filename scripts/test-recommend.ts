import { loadLocalEnv } from './loadEnv';
loadLocalEnv();

import assert from 'node:assert/strict';
import {
  generateRecommendations,
  type RecommendRequest,
  type RecommendResponse,
} from '../src/lib/comboEngine';
import { SLOTS, getDb } from '../src/lib/db';

function assertPackageInvariants(
  label: string,
  res: RecommendResponse,
  expectedStatus: 'full_9_slot' | 'weapons_only_fallback' | 'below_minimum'
) {
  assert.equal(res.ok, true, `${label}: ok should be true`);
  assert.equal(res.packages.length, 3, `${label}: must return 3 packages`);

  for (const pkg of res.packages) {
    assert.equal(
      pkg.budgetStatus,
      expectedStatus,
      `${label} (${pkg.id}): unexpected budgetStatus ${pkg.budgetStatus}`
    );
    assert.ok(
      pkg.overallHarmonyScore >= 0 && pkg.overallHarmonyScore <= 100,
      `${label} (${pkg.id}): harmony score out of range`
    );
    assert.ok(
      pkg.gloveWeaponSynergyScore >= 0 && pkg.gloveWeaponSynergyScore <= 100,
      `${label} (${pkg.id}): synergy score out of range`
    );
    if (expectedStatus !== 'below_minimum') {
      assert.ok(
        pkg.totalPriceTRY <= res.input.effectiveBudgetTRY + 0.05,
        `${label} (${pkg.id}): ${pkg.totalPriceTRY} TRY exceeds budget ${res.input.effectiveBudgetTRY} TRY`
      );
    }

    for (const slot of SLOTS) {
      const item = pkg.slots[slot];
      if (expectedStatus === 'full_9_slot') {
        assert.ok(item !== null, `${label} (${pkg.id}): missing slot ${slot}`);
      } else if (slot === 'knife' || slot === 'gloves') {
        assert.equal(item, null, `${label} (${pkg.id}): ${slot} should be null in fallback`);
      } else {
        assert.ok(item !== null, `${label} (${pkg.id}): missing weapon slot ${slot}`);
      }
      if (item) {
        assert.ok(
          item.csfloatSearchUrl.startsWith('https://csfloat.com/search?market_hash_name='),
          `${label}: invalid CSFloat URL`
        );
        assert.ok(
          Array.isArray(item.alternatives) && item.alternatives.length >= 1,
          `${label} (${pkg.id}) ${slot}: expected at least 1 swap alternative`
        );
        assert.ok(
          Array.isArray(item.wearOptions) &&
            item.wearOptions.length >= 1 &&
            item.wearOptions.some((w) => w.wear === item.wear),
          `${label} (${pkg.id}) ${slot}: expected wearOptions including ${item.wear}`
        );
      }
    }
  }
}

function summarize(title: string, res: RecommendResponse) {
  console.log(`\n=== ${title} (${res.computedInMs} ms) ===`);
  if (res.budgetWarning) {
    console.log('Uyarı:', res.budgetWarning);
  }
  if (res.minimumFullComboSuggestion) {
    console.log(
      'Min Tam Kombo Önerisi:',
      res.minimumFullComboSuggestion.message
    );
  }
  const rows = res.packages.map((p) => ({
    Paket: p.title,
    Durum: p.budgetStatus,
    ToplamTRY: p.totalPriceTRY,
    KullanımPct: `${p.budgetUtilizationPct}%`,
    Uyum: p.overallHarmonyScore,
    EldivenSinerji: p.gloveWeaponSynergyScore,
    Temizlik: p.averageWearCleanliness,
    Bıçak: p.slots.knife
      ? `${p.slots.knife.name} (${p.slots.knife.wear}) ₺${p.slots.knife.priceTRY}`
      : '-',
    Eldiven: p.slots.gloves
      ? `${p.slots.gloves.name} (${p.slots.gloves.wear}) ₺${p.slots.gloves.priceTRY}`
      : '-',
    AK47: p.slots.ak47
      ? `${p.slots.ak47.name} (${p.slots.ak47.wear}) ₺${p.slots.ak47.priceTRY}`
      : '-',
  }));
  console.table(rows);
}

async function main(): Promise<void> {
  const s1: RecommendRequest = {
    selectedColors: ['sector-11-ring-5'],
    harmonyMode: 'complementary',
    budgetTRY: 15_000,
    budgetStrategy: 'balanced',
    allowNeutralAccents: true,
    minWearPreference: 'any',
  };
  const r1 = await generateRecommendations(s1);
  assertPackageInvariants('Scenario 1 (15k)', r1, 'full_9_slot');
  summarize('Senaryo 1: 15.000 TL | Turkuaz | Complementary | Balanced', r1);

  const s2: RecommendRequest = {
    selectedColors: ['sector-4-ring-5'],
    harmonyMode: 'monochromatic',
    budgetTRY: 50_000,
    budgetStrategy: 'knife_glove_heavy',
    allowNeutralAccents: true,
    minWearPreference: 'ft_or_better',
  };
  const r2 = await generateRecommendations(s2);
  assertPackageInvariants('Scenario 2 (50k)', r2, 'full_9_slot');
  for (const pkg of r2.packages) {
    assert.ok(
      pkg.slots.knife!.priceTRY >= 50_000 * 0.495,
      `Scenario 2 (${pkg.id}): knife ${pkg.slots.knife!.priceTRY} TRY must be >= 50% of 50.000 TRY`
    );
    assert.ok(
      pkg.slots.gloves!.priceTRY <= 50_000 * 0.3 + 1,
      `Scenario 2 (${pkg.id}): gloves ${pkg.slots.gloves!.priceTRY} TRY must be <= 30% of 50.000 TRY`
    );
    for (const slot of SLOTS) {
      const wear = pkg.slots[slot]!.wear;
      assert.ok(
        wear !== 'Battle-Scarred' && wear !== 'Well-Worn',
        `Scenario 2 violated ft_or_better on ${slot}: ${wear}`
      );
    }
  }
  summarize('Senaryo 2: 50.000 TL | Kırmızı | Monochromatic | Knife+Glove Heavy | FT+', r2);

  const s3: RecommendRequest = {
    selectedColors: ['sector-6-ring-4', 'sector-11-ring-4'],
    harmonyMode: 'custom',
    budgetTRY: 150_000,
    budgetStrategy: 'weapons_heavy',
    allowNeutralAccents: false,
    minWearPreference: 'mw_or_better',
  };
  const r3 = await generateRecommendations(s3);
  assertPackageInvariants('Scenario 3 (150k)', r3, 'full_9_slot');
  const uniqueAnchors = new Set(
    r3.packages.map(
      (p) => `${p.slots.knife!.skinId}|${p.slots.gloves!.skinId}`
    )
  );
  assert.ok(
    uniqueAnchors.size >= 2,
    'Scenario 3 should produce diverse knife+glove anchors across packages'
  );
  summarize('Senaryo 3: 150.000 TL | Magenta+Turkuaz | Custom | Weapons Heavy | MW+', r3);

  const db = await getDb();
  const vulcanRes = await db.execute(
    "SELECT id FROM skins WHERE name = 'AK-47 | Vulcan' LIMIT 1"
  );
  const vulcanId = String(vulcanRes.rows[0].id);
  const s4: RecommendRequest = {
    selectedColors: ['sector-11-ring-6'],
    harmonyMode: 'analogous',
    budgetTRY: 50_000,
    budgetStrategy: 'balanced',
    allowNeutralAccents: true,
    lockedSkins: {
      ak47: vulcanId,
    },
  };
  const r4 = await generateRecommendations(s4);
  assertPackageInvariants('Scenario 4 (Locked Vulcan)', r4, 'full_9_slot');
  for (const pkg of r4.packages) {
    assert.equal(pkg.slots.ak47!.skinId, vulcanId, 'Locked AK-47 Vulcan must be preserved');
    assert.equal(pkg.slots.ak47!.isLocked, true, 'Locked flag must be true');
  }
  summarize('Senaryo 4: 50.000 TL | Kilitli AK-47 Vulcan', r4);

  const s5: RecommendRequest = {
    selectedColors: ['sector-4-ring-5'],
    harmonyMode: 'analogous',
    budgetTRY: 2_000,
    budgetStrategy: 'balanced',
    allowNeutralAccents: true,
  };
  const r5 = await generateRecommendations(s5);
  assertPackageInvariants('Scenario 5 (2k fallback)', r5, 'weapons_only_fallback');
  assert.ok(r5.budgetWarning !== null, 'Fallback must provide budgetWarning');
  assert.ok(
    r5.minimumFullComboSuggestion !== null,
    'Fallback must provide minimumFullComboSuggestion'
  );
  summarize('Senaryo 5: 2.000 TL | Düşük Bütçe Fallback (7 Silah)', r5);

  // Scenario 6: Single knife model filter (Karambit)
  const s6: RecommendRequest = {
    selectedColors: ['sector-11-ring-5'],
    harmonyMode: 'complementary',
    budgetTRY: 50_000,
    budgetStrategy: 'balanced',
    allowNeutralAccents: true,
    preferredKnifeType: 'Karambit',
  };
  const r6 = await generateRecommendations(s6);
  assertPackageInvariants('Scenario 6 (Karambit)', r6, 'full_9_slot');
  assert.equal(r6.input.preferredKnifeType, 'Karambit');
  for (const pkg of r6.packages) {
    assert.equal(
      pkg.slots.knife!.weaponName,
      'Karambit',
      `Scenario 6 (${pkg.id}): expected Karambit, got ${pkg.slots.knife!.weaponName}`
    );
    for (const alt of pkg.slots.knife!.alternatives) {
      assert.equal(
        alt.weaponName,
        'Karambit',
        `Scenario 6 (${pkg.id}): knife alternative ${alt.name} must also be Karambit`
      );
    }
  }
  summarize('Senaryo 6: 50.000 TL | Bıçak Modeli: Karambit', r6);

  // Scenario 7: Knife model too expensive for budget (Butterfly Knife at 10.000 TL)
  const s7: RecommendRequest = {
    selectedColors: ['sector-4-ring-5'],
    harmonyMode: 'analogous',
    budgetTRY: 10_000,
    budgetStrategy: 'balanced',
    allowNeutralAccents: true,
    preferredKnifeType: 'Butterfly Knife',
  };
  const r7 = await generateRecommendations(s7);
  assertPackageInvariants('Scenario 7 (Butterfly fallback)', r7, 'weapons_only_fallback');
  assert.ok(
    r7.budgetWarning?.includes('Butterfly Knife'),
    'Scenario 7: budgetWarning must mention Butterfly Knife'
  );
  assert.equal(
    r7.minimumFullComboSuggestion?.knife.weaponName,
    'Butterfly Knife',
    'Scenario 7: minimumFullComboSuggestion knife must be Butterfly Knife'
  );
  summarize('Senaryo 7: 10.000 TL | Bıçak Modeli: Butterfly Knife Fallback', r7);

  console.log('\nTüm 7 öneri motoru senaryosu başarıyla doğrulandı!');
}

main().catch((err) => {
  console.error('Öneri motoru testi başarısız:', err);
  process.exit(1);
});
