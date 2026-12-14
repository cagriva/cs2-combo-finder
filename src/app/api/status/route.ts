import { NextResponse } from 'next/server';
import { getStatusSnapshot } from '@/lib/scheduler';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  try {
    const status = await getStatusSnapshot();
    return NextResponse.json(status, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { ok: false, error: message },
      { status: 500 }
    );
  }
}
