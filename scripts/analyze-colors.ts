import { loadLocalEnv } from './loadEnv';
loadLocalEnv();

import { getCellById, getRingById, getSectorById, type DominantColor } from '../src/lib/colorWheel';
import { analyzeAllSkins } from '../src/lib/colorExtractor';
import { SLOTS, getDb } from '../src/lib/db';

interface FamousQuery {
  name: string;
  phase?: string;
}

const FAMOUS_SKINS: FamousQuery[] = [
  { name: 'AK-47 | Vulcan' },
  { name: 'AWP | Dragon Lore' },
  { name: '★ Sport Gloves | Vice' },
  { name: '★ Butterfly Knife | Doppler', phase: 'Ruby' },
  { name: '★ Butterfly Knife | Doppler', phase: 'Phase 2' },
  { name: '★ Karambit | Gamma Doppler', phase: 'Emerald' },
  { name: 'USP-S | Printstream' },
  { name: 'Glock-18 | Fade' },
  { name: 'AK-47 | Redline' },
  { name: 'AK-47 | Slate' },
  { name: '★ Sport Gloves | Nocts' },
  { name: '★ Karambit' },
];

async function main(): Promise<void> {
  console.log('=== CS2 Skin Renk Analizi Başlatılıyor (concurrency: 10) ===');

  const result = await analyzeAllSkins({
    concurrency: 10,
    onProgress: (done, total) => {
      if (done % 100 === 0 || done === total) {
        console.log(`İlerleme: ${done}/${total} skin işlendi`);
      }
    },
  });

  console.log('\n=== Özet ===');
  console.log({
    totalSkins: result.totalSkins,
    processedCount: result.processedCount,
    cacheHits: result.cacheHits,
    downloadedCount: result.downloadedCount,
    failedCount: result.failedCount,
    durationMs: result.durationMs,
  });

  if (result.failedCount > 0) {
    console.error('Hatalı skinler:', result.failures.slice(0, 10));
    process.exit(1);
  }

  const db = await getDb();

  const coverageRes = await db.execute(
    `SELECT
       s.slot AS slot,
       COUNT(s.id) AS totalSkins,
       COUNT(sc.skin_id) AS analyzedSkins,
       SUM(CASE WHEN sc.is_achromatic = 1 THEN 1 ELSE 0 END) AS achromaticSkins
     FROM skins s
     LEFT JOIN skin_colors sc ON sc.skin_id = s.id
     GROUP BY s.slot`
  );

  const bySlot = new Map(
    coverageRes.rows.map((r) => [
      String(r.slot),
      {
        totalSkins: Number(r.totalSkins ?? 0),
        analyzedSkins: Number(r.analyzedSkins ?? 0),
        achromaticSkins: Number(r.achromaticSkins ?? 0),
      },
    ])
  );

  let missingCoverage = false;
  const coverageRows = SLOTS.map((slot) => {
    const row = bySlot.get(slot);
    if (!row || row.totalSkins !== row.analyzedSkins) {
      missingCoverage = true;
    }
    return {
      Slot: slot,
      TotalSkins: row?.totalSkins ?? 0,
      Analyzed: row?.analyzedSkins ?? 0,
      Achromatic: row?.achromaticSkins ?? 0,
      Chromatic: (row?.analyzedSkins ?? 0) - (row?.achromaticSkins ?? 0),
    };
  });

  console.log('\n9 Slot Renk Analizi Kapsamı:');
  console.table(coverageRows);

  if (missingCoverage) {
    console.error('HATA: Bazı slotlarda analiz edilmemiş skin kaldı!');
    process.exit(1);
  }

  console.log('\n=== Örnek Ünlü Skinlerin Çıkarılan Renk Profilleri ===');
  const famousRows: Array<Record<string, string | number>> = [];

  for (const target of FAMOUS_SKINS) {
    const res = target.phase
      ? await db.execute({
          sql: `SELECT s.name, s.phase, sc.*
                FROM skins s
                INNER JOIN skin_colors sc ON sc.skin_id = s.id
                WHERE s.name = ? AND s.phase = ?
                LIMIT 1`,
          args: [target.name, target.phase],
        })
      : await db.execute({
          sql: `SELECT s.name, s.phase, sc.*
                FROM skins s
                INNER JOIN skin_colors sc ON sc.skin_id = s.id
                WHERE s.name = ?
                LIMIT 1`,
          args: [target.name],
        });

    const row = res.rows[0];
    if (!row) continue;

    const dominants = JSON.parse(
      String(row.dominant_colors)
    ) as DominantColor[];
    const tags = JSON.parse(String(row.secondary_tags)) as string[];
    const cellId = String(row.primary_cell_id);
    const cell = getCellById(cellId);
    const sector =
      row.sector_id !== null && row.sector_id !== undefined
        ? getSectorById(Number(row.sector_id))
        : null;
    const ring =
      row.ring_id !== null && row.ring_id !== undefined
        ? getRingById(Number(row.ring_id))
        : null;

    const displayName = row.phase
      ? `${String(row.name)} (${String(row.phase)})`
      : String(row.name);

    famousRows.push({
      Skin: displayName,
      Tip: Number(row.is_achromatic) === 1 ? 'Akromatik' : 'Renkli',
      BaskınHEX: String(row.primary_hex),
      İlk4Renk: dominants
        .map((c) => `${c.hex}(${Math.round(c.weight)}%)`)
        .join(', '),
      ÇarkHücresi: cellId,
      DilimHalka:
        sector && ring
          ? `${sector.id}: ${sector.name} | Halka ${ring.id}`
          : cell?.name ?? cellId,
      DeltaE2000: Number(row.match_delta_e),
      Etiketler: tags.join(', ') || '-',
    });
  }

  console.table(famousRows);
}

main().catch((err) => {
  console.error('Renk analizi başarısız:', err);
  process.exit(1);
});
