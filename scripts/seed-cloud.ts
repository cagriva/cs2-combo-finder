import { loadLocalEnv } from './loadEnv';
loadLocalEnv();

import { analyzeAllSkins } from '../src/lib/colorExtractor';
import {
  SLOTS,
  getDatabaseTargetInfo,
  getStatusStats,
} from '../src/lib/db';
import { syncCatalog, syncPricesAndRate } from '../src/lib/sync';

async function main(): Promise<void> {
  const startedAt = Date.now();
  const target = getDatabaseTargetInfo();

  console.log('=== CS2 Combo Finder Cloud / Local Veritabanı Seed İşlemi ===');
  console.log(
    `Hedef Veritabanı: ${target.isCloud ? `Turso Cloud (${target.url})` : `Yerel libSQL (${target.url})`}`
  );

  // 1. Katalog senkronizasyonu (9 slot, 1.030 skin)
  console.log('\n[1/3] ByMykel CS2 kataloğu senkronize ediliyor...');
  const catalogRes = await syncCatalog('seed-cloud');
  if (!catalogRes.ok) {
    console.error('Katalog senkronizasyonu başarısız:', catalogRes.error);
    process.exit(1);
  }
  console.log(
    `Katalog tamamlandı: ${catalogRes.details?.upsertedCount ?? 0} skin yazıldı.`
  );

  // 2. Lokal sharp görsel önbellekleme + CIELAB renk analizi (batch write)
  console.log('\n[2/3] Skin görselleri sharp ile analiz ediliyor (concurrency: 10)...');
  const colorRes = await analyzeAllSkins({
    concurrency: 10,
    onProgress: (done, total) => {
      if (done % 100 === 0 || done === total) {
        console.log(`  Renk analizi ilerlemesi: ${done}/${total}`);
      }
    },
  });
  if (colorRes.failedCount > 0) {
    console.error('Renk analizinde hatalı skinler var:', colorRes.failures.slice(0, 5));
    process.exit(1);
  }
  console.log(
    `Renk analizi tamamlandı (${colorRes.durationMs} ms, önbellek: ${colorRes.cacheHits}, indirilen: ${colorRes.downloadedCount}).`
  );

  // 3. CSFloat fiyatları + USD/TRY kuru (250'şerlik batch write)
  console.log('\n[3/3] CSFloat fiyatları ve USD/TRY kuru yükleniyor...');
  const priceAndFxRes = await syncPricesAndRate('seed-cloud');
  if (!priceAndFxRes.prices.ok) {
    console.error('CSFloat fiyat yüklemesi başarısız:', priceAndFxRes.prices.error);
    process.exit(1);
  }
  if (!priceAndFxRes.exchangeRate.ok) {
    console.error('USD/TRY kur yüklemesi başarısız:', priceAndFxRes.exchangeRate.error);
    process.exit(1);
  }

  const stats = await getStatusStats();
  console.log('\n=== Seed Özeti ===');
  console.log(`Toplam Süre: ${Date.now() - startedAt} ms`);
  console.log(`Toplam Skin: ${stats.totalSkins}`);
  console.log(`Renk Profili Analizi: ${stats.analyzedColorCount}`);
  console.log(`Fiyatlandırılmış Varyant: ${stats.pricedVariants}`);
  console.log(
    `USD/TRY Kuru: ${stats.usdTryRate} (${stats.usdTrySource ?? 'unknown'})`
  );

  console.table(
    SLOTS.map((slot) => {
      const row = stats.slots.find((s) => s.slot === slot);
      return {
        Slot: slot,
        Skins: row?.skinCount ?? 0,
        PricedSkins: row?.pricedSkinCount ?? 0,
        PriceVariants: row?.priceVariantCount ?? 0,
      };
    })
  );
}

main().catch((err) => {
  console.error('Seed işlemi hata ile sonlandı:', err);
  process.exit(1);
});
