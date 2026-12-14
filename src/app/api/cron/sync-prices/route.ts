import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { syncPricesAndRate } from '@/lib/sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function isAuthorizedCronRequest(
  authHeader: string | null,
  expectedSecret: string
): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return false;
  }
  const provided = authHeader.slice('Bearer '.length).trim();
  const expectedBuf = Buffer.from(expectedSecret, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function GET(request: Request): Promise<NextResponse> {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return NextResponse.json(
      { ok: false, error: 'CRON_SECRET ortam değişkeni yapılandırılmamış.' },
      { status: 500 }
    );
  }

  const authHeader = request.headers.get('authorization');
  if (!isAuthorizedCronRequest(authHeader, cronSecret)) {
    return NextResponse.json(
      { ok: false, error: 'Yetkisiz istek: geçersiz CRON_SECRET.' },
      { status: 401 }
    );
  }

  try {
    const result = await syncPricesAndRate('cron');
    const updatedPricesCount = Number(
      result.prices.details?.matchedVariants ?? 0
    );
    const matchedSkins = Number(result.prices.details?.matchedSkins ?? 0);
    const usdTryRate = result.exchangeRate.details?.rate ?? null;
    const usdTrySource = result.exchangeRate.details?.source ?? null;

    if (!result.prices.ok) {
      return NextResponse.json(
        {
          ok: false,
          trigger: 'cron',
          durationMs: result.durationMs,
          updatedPricesCount,
          matchedSkins,
          usdTryRate,
          usdTrySource,
          cachedPricesPreserved: true,
          error: result.prices.error ?? 'CSFloat fiyat senkronizasyonu başarısız.',
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        ok: result.ok,
        trigger: 'cron',
        durationMs: result.durationMs,
        updatedPricesCount,
        matchedSkins,
        usdTryRate,
        usdTrySource,
        syncedAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      {
        ok: false,
        trigger: 'cron',
        cachedPricesPreserved: true,
        error: message,
      },
      { status: 500 }
    );
  }
}
