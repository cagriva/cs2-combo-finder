import { loadLocalEnv } from './loadEnv';
loadLocalEnv();

import { SLOTS, getDb, getStatusStats, type SlotType } from '../src/lib/db';
import { syncAll } from '../src/lib/sync';

async function main(): Promise<void> {
  console.log('=== CS2 Combo Finder Senkronizasyon Testi Başlatılıyor ===');
  const result = await syncAll('cli-test');

  if (!result.catalog?.ok) {
    console.error('Katalog senkronizasyonu başarısız:', result.catalog?.error);
    process.exit(1);
  }
  if (!result.prices.ok) {
    console.error('CSFloat fiyat senkronizasyonu başarısız:', result.prices.error);
    process.exit(1);
  }
  if (!result.exchangeRate.ok) {
    console.error('USD/TRY kur senkronizasyonu başarısız:', result.exchangeRate.error);
    process.exit(1);
  }

  const stats = await getStatusStats();
  const db = await getDb();
  const usdTry = stats.usdTryRate ?? 0;

  console.log(`\nSüre: ${result.durationMs} ms`);
  console.log(`Toplam Skin: ${stats.totalSkins}`);
  console.log(`Fiyatlandırılmış Skin: ${stats.pricedSkins}`);
  console.log(`Toplam Fiyat Varyantı: ${stats.pricedVariants}`);
  console.log(
    `USD/TRY Kuru: ${usdTry} (${stats.usdTrySource ?? 'unknown'}) | Güncelleme: ${stats.usdTryUpdatedAt}`
  );

  const tableRows: Array<Record<string, string | number>> = [];
  let hasEmptySlot = false;

  for (const slot of SLOTS) {
    const slotInfo = stats.slots.find((s) => s.slot === slot);
    if (!slotInfo || slotInfo.skinCount === 0 || slotInfo.priceVariantCount === 0) {
      hasEmptySlot = true;
    }

    const sampleRes = await db.execute({
      sql: `SELECT sp.market_hash_name, sp.price_usd, sp.qty
            FROM skin_prices sp
            INNER JOIN skins s ON s.id = sp.skin_id
            WHERE s.slot = ?
            ORDER BY sp.qty DESC, sp.price_usd ASC
            LIMIT 1`,
      args: [slot],
    });
    const sample = sampleRes.rows[0];

    const matchPct =
      slotInfo && slotInfo.skinCount > 0
        ? `${((slotInfo.pricedSkinCount / slotInfo.skinCount) * 100).toFixed(1)}%`
        : '0%';

    tableRows.push({
      Slot: slot,
      Skins: slotInfo?.skinCount ?? 0,
      PricedSkins: slotInfo?.pricedSkinCount ?? 0,
      CSFloatVariants: slotInfo?.priceVariantCount ?? 0,
      MatchRate: matchPct,
      SampleItem: sample
        ? `${String(sample.market_hash_name)} ($${Number(sample.price_usd).toFixed(2)} / ₺${(
            Number(sample.price_usd) * usdTry
          ).toFixed(2)}, qty:${Number(sample.qty)})`
        : 'N/A',
    });
  }

  console.log('\n9 Slot Özeti:');
  console.table(tableRows);

  const placeholders = SLOTS.map(() => '?').join(', ');
  const extraSlotsRes = await db.execute({
    sql: `SELECT DISTINCT slot FROM skins WHERE slot NOT IN (${placeholders})`,
    args: [...(SLOTS as readonly SlotType[])],
  });

  if (extraSlotsRes.rows.length > 0) {
    console.error('Beklenmeyen slot bulundu:', extraSlotsRes.rows);
    process.exit(1);
  }

  if (hasEmptySlot) {
    console.error('HATA: En az bir slotta 0 skin veya 0 fiyat eşleşmesi var!');
    process.exit(1);
  }

  console.log('Senkronizasyon testi tüm 9 slot için başarıyla tamamlandı.');
}

main().catch((err) => {
  console.error('Senkronizasyon testi hata ile sonlandı:', err);
  process.exit(1);
});
