import { NextResponse } from 'next/server';
import { getMetadata, setMetadata } from '@/lib/db';
import { getStatusSnapshot } from '@/lib/scheduler';
import { syncPricesAndRate } from '@/lib/sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MANUAL_SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const MANUAL_SYNC_META_KEY = 'prices_last_manual_sync_at';

function parseIsoMs(iso: string | null): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function POST(): Promise<NextResponse> {
  try {
    const nowMs = Date.now();
    const [lastManualIso, lastPricesSyncIso] = await Promise.all([
      getMetadata(MANUAL_SYNC_META_KEY),
      getMetadata('prices_last_sync_at'),
    ]);

    const lastSyncMs = Math.max(
      parseIsoMs(lastManualIso),
      parseIsoMs(lastPricesSyncIso)
    );
    const elapsedMs = nowMs - lastSyncMs;

    if (lastSyncMs > 0 && elapsedMs < MANUAL_SYNC_COOLDOWN_MS) {
      const retryAfterSeconds = Math.ceil(
        (MANUAL_SYNC_COOLDOWN_MS - elapsedMs) / 1000
      );
      return NextResponse.json(
        {
          ok: false,
          error: `Manuel yenileme 5 dakikada bir yapılabilir. Lütfen ${retryAfterSeconds} saniye bekleyin.`,
          retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(retryAfterSeconds),
          },
        }
      );
    }

    const nowIso = new Date(nowMs).toISOString();
    await setMetadata(MANUAL_SYNC_META_KEY, nowIso, nowIso);

    const result = await syncPricesAndRate('manual');
    const status = await getStatusSnapshot();

    if (!result.prices.ok) {
      return NextResponse.json(
        {
          ok: false,
          error:
            result.prices.error ??
            'CSFloat fiyat güncellemesi başarısız oldu; mevcut önbellek fiyatları korundu.',
          cachedPricesPreserved: true,
          sync: result,
          status,
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        ok: result.ok,
        sync: result,
        status,
      },
      { status: 200 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      {
        ok: false,
        error: message,
        cachedPricesPreserved: true,
      },
      { status: 500 }
    );
  }
}
