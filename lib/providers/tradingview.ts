import { computeQarpScore } from '../qarp-scoring';
import type { Stock } from '../types';

const TV_SCANNER_URL = 'https://scanner.tradingview.com/america/scan';

const TV_COLUMNS = [
  'name',
  'description',
  'exchange',
  'close',
  'change',
  'market_cap_basic',
  'price_earnings_ttm',
  'price_earnings_growth_ttm',
  'price_book_fq',
  'price_sales_current',
  'enterprise_value_ebitda_ttm',
  'price_free_cash_flow_ttm',
  'return_on_equity',
  'return_on_invested_capital',
  'return_on_assets',
  'gross_margin',
  'operating_margin',
  'after_tax_margin',
  'free_cash_flow_margin_ttm',
  'debt_to_equity',
  'current_ratio',
  'total_revenue_yoy_growth_ttm',
  'earnings_per_share_diluted_yoy_growth_ttm',
  'free_cash_flow_ttm',
  'dividends_yield_current',
  'beta_1_year',
  'Perf.Y',
  'Perf.YTD',
  'sector',
  'industry',
] as const;

interface TvScanRow {
  s: string;
  d: Array<string | number | null>;
}

interface TvScanResponse {
  totalCount: number;
  data: TvScanRow[];
}

function toNum(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Number(v.toFixed(4));
}

function toStr(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Fetches top US NYSE & NASDAQ common equities (Market Cap >= $2B) from
 * TradingView's free public US equity scanner API and computes QARP scores.
 */
export async function fetchLiveUsStocks(limit = 600): Promise<{
  stocks: Stock[];
  provider: string;
  totalAvailable: number;
}> {
  const payload = {
    filter: [
      { left: 'market_cap_basic', operation: 'greater', right: 2000000000 },
      { left: 'type', operation: 'in_range', right: ['stock'] },
      { left: 'subtype', operation: 'in_range', right: ['common'] },
      { left: 'exchange', operation: 'in_range', right: ['NYSE', 'NASDAQ'] },
      { left: 'is_primary', operation: 'equal', right: true },
    ],
    options: { lang: 'en' },
    markets: ['america'],
    symbols: { query: { types: [] }, tickers: [] },
    columns: [...TV_COLUMNS],
    sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
    range: [0, limit],
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(TV_SCANNER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; QARPDashboard/1.0)',
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`TradingView Scanner returned HTTP ${res.status}`);
    }

    const json = (await res.json()) as TvScanResponse;
    const nowIso = new Date().toISOString();
    const seen = new Set<string>();
    const stocks: Stock[] = [];

    for (const row of json.data ?? []) {
      const d = row.d;
      if (!Array.isArray(d) || d.length < TV_COLUMNS.length) continue;

      const symbol = toStr(d[0]);
      const name = toStr(d[1]);
      if (!symbol || !name || seen.has(symbol)) continue;
      seen.add(symbol);

      const marketCap = toNum(d[5]);
      const fcfTtm = toNum(d[23]);
      const pFcf = toNum(d[11]);

      // Compute FCF Yield (%) directly from FCF / Market Cap, or fallback to 100 / P/FCF
      let fcfYield: number | null = null;
      if (fcfTtm !== null && marketCap !== null && marketCap > 0) {
        fcfYield = Number(((fcfTtm / marketCap) * 100).toFixed(2));
      } else if (pFcf !== null && pFcf > 0) {
        fcfYield = Number((100 / pFcf).toFixed(2));
      }

      const partial: Omit<Stock, 'quality_score' | 'value_score' | 'qarp_score'> = {
        symbol,
        name,
        exchange: toStr(d[2]),
        price: toNum(d[3]),
        change_pct: toNum(d[4]),
        market_cap: marketCap,
        pe_ratio: toNum(d[6]),
        peg_ratio: toNum(d[7]),
        pb_ratio: toNum(d[8]),
        ps_ratio: toNum(d[9]),
        ev_ebitda: toNum(d[10]),
        p_fcf: pFcf,
        fcf_yield: fcfYield,
        roe: toNum(d[12]),
        roic: toNum(d[13]),
        roa: toNum(d[14]),
        gross_margin: toNum(d[15]),
        operating_margin: toNum(d[16]),
        net_margin: toNum(d[17]),
        fcf_margin: toNum(d[18]),
        debt_to_equity: toNum(d[19]),
        current_ratio: toNum(d[20]),
        revenue_growth: toNum(d[21]),
        eps_growth: toNum(d[22]),
        free_cash_flow: fcfTtm,
        dividend_yield: toNum(d[24]) ?? 0,
        beta: toNum(d[25]),
        perf_1y: toNum(d[26]),
        perf_ytd: toNum(d[27]),
        sector: toStr(d[28]) ?? 'Other',
        industry: toStr(d[29]) ?? 'Other',
        updated_at: nowIso,
      };

      const scores = computeQarpScore(partial);
      stocks.push({
        ...partial,
        ...scores,
      });
    }

    return {
      stocks,
      provider: 'TradingView US Equity Scanner',
      totalAvailable: json.totalCount ?? stocks.length,
    };
  } finally {
    clearTimeout(timeout);
  }
}
