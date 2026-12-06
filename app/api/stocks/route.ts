import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import { syncStocksToSupabase } from '@/lib/sync-stocks';
import type { Stock, SyncLog } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();

    const [{ data: stocks, error: stocksError }, { data: logs }] = await Promise.all([
      supabase
        .from('stocks')
        .select('*')
        .order('qarp_score', { ascending: false })
        .limit(1000),
      supabase
        .from('sync_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1),
    ]);

    if (stocksError) {
      return NextResponse.json({ error: stocksError.message }, { status: 500 });
    }

    // Auto-populate on very first load if database has no stocks yet
    if (!stocks || stocks.length === 0) {
      const synced = await syncStocksToSupabase(600);
      const sectors = Array.from(
        new Set(synced.stocks.map((s) => s.sector).filter((s): s is string => Boolean(s)))
      ).sort();

      return NextResponse.json({
        stocks: synced.stocks,
        lastSync: synced.syncLog,
        sectors,
        autoSynced: true,
      });
    }

    const typedStocks = stocks as Stock[];
    const sectors = Array.from(
      new Set(typedStocks.map((s) => s.sector).filter((s): s is string => Boolean(s)))
    ).sort();

    return NextResponse.json({
      stocks: typedStocks,
      lastSync: ((logs?.[0] as SyncLog | undefined) ?? null),
      sectors,
      autoSynced: false,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load stocks';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
