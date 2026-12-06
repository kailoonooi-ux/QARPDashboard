import { NextResponse } from 'next/server';
import { syncStocksToSupabase } from '@/lib/sync-stocks';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const result = await syncStocksToSupabase(600);
    const sectors = Array.from(
      new Set(result.stocks.map((s) => s.sector).filter((s): s is string => Boolean(s)))
    ).sort();

    return NextResponse.json({
      stocks: result.stocks,
      lastSync: result.syncLog,
      sectors,
      totalAvailable: result.totalAvailable,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to refresh market data';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
