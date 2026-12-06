import { fetchLiveUsStocks } from './providers/tradingview';
import { getSupabaseServerClient } from './supabase';
import type { Stock, SyncLog } from './types';

export interface SyncResult {
  stocks: Stock[];
  syncLog: SyncLog;
  totalAvailable: number;
}

export async function syncStocksToSupabase(limit = 600): Promise<SyncResult> {
  const supabase = getSupabaseServerClient();
  const startedAt = Date.now();

  try {
    const { stocks, provider, totalAvailable } = await fetchLiveUsStocks(limit);

    // Upsert in parallel batches of 200 for low-latency refreshes
    const chunkSize = 200;
    const batches: Stock[][] = [];
    for (let i = 0; i < stocks.length; i += chunkSize) {
      batches.push(stocks.slice(i, i + chunkSize));
    }

    const results = await Promise.all(
      batches.map((batch) =>
        supabase.from('stocks').upsert(batch, { onConflict: 'symbol' })
      )
    );
    const firstErr = results.find((r) => r.error)?.error;
    if (firstErr) {
      throw new Error(`Supabase upsert error: ${firstErr.message}`);
    }

    const durationMs = Date.now() - startedAt;
    const { data: logRow, error: logError } = await supabase
      .from('sync_logs')
      .insert({
        provider,
        status: 'success',
        stocks_synced: stocks.length,
        duration_ms: durationMs,
        message: `Synced top ${stocks.length} of ${totalAvailable} US equities (>= $2B market cap).`,
      })
      .select()
      .single();

    if (logError) {
      console.error('Failed to record sync_log:', logError.message);
    }

    const syncLog: SyncLog = (logRow as SyncLog) ?? {
      id: 0,
      provider,
      status: 'success',
      stocks_synced: stocks.length,
      duration_ms: durationMs,
      message: `Synced ${stocks.length} US equities.`,
      created_at: new Date().toISOString(),
    };

    const sorted = [...stocks].sort((a, b) => b.qarp_score - a.qarp_score);
    return { stocks: sorted, syncLog, totalAvailable };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    const message = err instanceof Error ? err.message : 'Unknown refresh error';
    await supabase.from('sync_logs').insert({
      provider: 'TradingView US Equity Scanner',
      status: 'error',
      stocks_synced: 0,
      duration_ms: durationMs,
      message,
    });
    throw err;
  }
}
