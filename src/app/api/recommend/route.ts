import { NextResponse } from 'next/server';
import {
  generateRecommendations,
  validateRecommendInput,
} from '@/lib/comboEngine';
import { getStatusStats } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Geçersiz JSON gövdesi gönderildi.' },
      { status: 400 }
    );
  }

  let validated;
  try {
    validated = validateRecommendInput(rawBody);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }

  const stats = await getStatusStats();
  if (
    stats.totalSkins === 0 ||
    stats.pricedVariants === 0 ||
    stats.analyzedColorCount === 0 ||
    !stats.usdTryRate
  ) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'Veritabanı henüz hazır değil (katalog, CSFloat fiyatları, kur ve renk analizi tamamlanmalıdır).',
      },
      { status: 503 }
    );
  }

  try {
    const recommendation = await generateRecommendations(validated);
    return NextResponse.json(recommendation, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isClientConstraintError =
      message.includes('Kilitlenen skin') || message.includes('Geçersiz');
    return NextResponse.json(
      { ok: false, error: message },
      { status: isClientConstraintError ? 400 : 500 }
    );
  }
}
