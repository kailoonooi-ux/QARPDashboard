import type { FilterOperator, MetricKey } from './types';

export type MetricCategory = 'Composite' | 'Quality' | 'Valuation' | 'Growth' | 'Health' | 'Market';

export type MetricFormat = 'score' | 'currency' | 'percent' | 'ratio' | 'market_cap' | 'number';

export interface MetricDefinition {
  key: MetricKey;
  label: string;
  shortLabel: string;
  category: MetricCategory;
  format: MetricFormat;
  defaultOperator: FilterOperator;
  defaultValue: number;
  defaultValueMax?: number;
  step: number;
  higherIsBetter?: boolean;
  description: string;
}

export const METRICS: MetricDefinition[] = [
  {
    key: 'qarp_score',
    label: 'QARP Composite Score',
    shortLabel: 'QARP',
    category: 'Composite',
    format: 'score',
    defaultOperator: 'gte',
    defaultValue: 65,
    step: 1,
    higherIsBetter: true,
    description: 'Combined Quality (0-50) + Valuation (0-50) score out of 100.',
  },
  {
    key: 'quality_score',
    label: 'Quality Pillar Score',
    shortLabel: 'Quality',
    category: 'Composite',
    format: 'score',
    defaultOperator: 'gte',
    defaultValue: 32,
    step: 1,
    higherIsBetter: true,
    description: 'Profitability, capital efficiency, margins, and balance sheet score (0-50).',
  },
  {
    key: 'value_score',
    label: 'Valuation Pillar Score',
    shortLabel: 'Value',
    category: 'Composite',
    format: 'score',
    defaultOperator: 'gte',
    defaultValue: 30,
    step: 1,
    higherIsBetter: true,
    description: 'Earnings multiple, EV/EBITDA, PEG, and free cash flow yield score (0-50).',
  },
  {
    key: 'roic',
    label: 'Return on Invested Capital (ROIC %)',
    shortLabel: 'ROIC',
    category: 'Quality',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 15,
    step: 1,
    higherIsBetter: true,
    description: 'Operating efficiency in generating returns across debt and equity capital.',
  },
  {
    key: 'roe',
    label: 'Return on Equity (ROE %)',
    shortLabel: 'ROE',
    category: 'Quality',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 15,
    step: 1,
    higherIsBetter: true,
    description: 'Net income generated per dollar of shareholders equity.',
  },
  {
    key: 'roa',
    label: 'Return on Assets (ROA %)',
    shortLabel: 'ROA',
    category: 'Quality',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 8,
    step: 1,
    higherIsBetter: true,
    description: 'Net profitability relative to total company assets.',
  },
  {
    key: 'gross_margin',
    label: 'Gross Margin (%)',
    shortLabel: 'Gross Mgn',
    category: 'Quality',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 40,
    step: 1,
    higherIsBetter: true,
    description: 'Pricing power and unit-economic moat indicator.',
  },
  {
    key: 'operating_margin',
    label: 'Operating Margin (%)',
    shortLabel: 'Op Mgn',
    category: 'Quality',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 15,
    step: 1,
    higherIsBetter: true,
    description: 'Core business earnings efficiency before interest and taxes.',
  },
  {
    key: 'net_margin',
    label: 'Net Profit Margin (%)',
    shortLabel: 'Net Mgn',
    category: 'Quality',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 12,
    step: 1,
    higherIsBetter: true,
    description: 'Bottom-line profit retained from revenue.',
  },
  {
    key: 'fcf_margin',
    label: 'Free Cash Flow Margin (%)',
    shortLabel: 'FCF Mgn',
    category: 'Quality',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 12,
    step: 1,
    higherIsBetter: true,
    description: 'Percentage of revenue converted into free cash flow.',
  },
  {
    key: 'pe_ratio',
    label: 'P/E Ratio (TTM)',
    shortLabel: 'P/E',
    category: 'Valuation',
    format: 'ratio',
    defaultOperator: 'between',
    defaultValue: 5,
    defaultValueMax: 28,
    step: 0.5,
    higherIsBetter: false,
    description: 'Share price divided by trailing 12-month diluted EPS.',
  },
  {
    key: 'peg_ratio',
    label: 'PEG Ratio',
    shortLabel: 'PEG',
    category: 'Valuation',
    format: 'ratio',
    defaultOperator: 'between',
    defaultValue: 0.1,
    defaultValueMax: 2.0,
    step: 0.1,
    higherIsBetter: false,
    description: 'P/E ratio adjusted for earnings growth rate.',
  },
  {
    key: 'ev_ebitda',
    label: 'EV / EBITDA',
    shortLabel: 'EV/EBITDA',
    category: 'Valuation',
    format: 'ratio',
    defaultOperator: 'between',
    defaultValue: 2,
    defaultValueMax: 18,
    step: 0.5,
    higherIsBetter: false,
    description: 'Enterprise value relative to operating cash earnings.',
  },
  {
    key: 'fcf_yield',
    label: 'Free Cash Flow Yield (%)',
    shortLabel: 'FCF Yield',
    category: 'Valuation',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 3.5,
    step: 0.5,
    higherIsBetter: true,
    description: 'Trailing 12-month free cash flow divided by market cap.',
  },
  {
    key: 'p_fcf',
    label: 'Price / Free Cash Flow',
    shortLabel: 'P/FCF',
    category: 'Valuation',
    format: 'ratio',
    defaultOperator: 'between',
    defaultValue: 3,
    defaultValueMax: 28,
    step: 1,
    higherIsBetter: false,
    description: 'Market cap relative to trailing free cash flow.',
  },
  {
    key: 'pb_ratio',
    label: 'Price / Book',
    shortLabel: 'P/B',
    category: 'Valuation',
    format: 'ratio',
    defaultOperator: 'lte',
    defaultValue: 8,
    step: 0.5,
    higherIsBetter: false,
    description: 'Market value relative to net book value.',
  },
  {
    key: 'ps_ratio',
    label: 'Price / Sales',
    shortLabel: 'P/S',
    category: 'Valuation',
    format: 'ratio',
    defaultOperator: 'lte',
    defaultValue: 6,
    step: 0.5,
    higherIsBetter: false,
    description: 'Market cap relative to trailing 12-month revenue.',
  },
  {
    key: 'revenue_growth',
    label: 'Revenue Growth YoY (%)',
    shortLabel: 'Rev Grw',
    category: 'Growth',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 8,
    step: 1,
    higherIsBetter: true,
    description: 'Trailing 12-month year-over-year top-line revenue growth.',
  },
  {
    key: 'eps_growth',
    label: 'EPS Growth YoY (%)',
    shortLabel: 'EPS Grw',
    category: 'Growth',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 10,
    step: 1,
    higherIsBetter: true,
    description: 'Trailing 12-month diluted earnings per share growth.',
  },
  {
    key: 'debt_to_equity',
    label: 'Debt / Equity',
    shortLabel: 'Debt/Eq',
    category: 'Health',
    format: 'ratio',
    defaultOperator: 'lte',
    defaultValue: 1.0,
    step: 0.1,
    higherIsBetter: false,
    description: 'Total debt relative to shareholders equity (lower indicates fortress balance sheet).',
  },
  {
    key: 'current_ratio',
    label: 'Current Ratio',
    shortLabel: 'Curr Ratio',
    category: 'Health',
    format: 'ratio',
    defaultOperator: 'gte',
    defaultValue: 1.2,
    step: 0.1,
    higherIsBetter: true,
    description: 'Short-term liquidity ratio of current assets to current liabilities.',
  },
  {
    key: 'dividend_yield',
    label: 'Dividend Yield (%)',
    shortLabel: 'Div Yield',
    category: 'Market',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 1.5,
    step: 0.25,
    higherIsBetter: true,
    description: 'Annualized cash dividend yield.',
  },
  {
    key: 'market_cap',
    label: 'Market Cap ($)',
    shortLabel: 'Mkt Cap',
    category: 'Market',
    format: 'market_cap',
    defaultOperator: 'gte',
    defaultValue: 5000000000,
    step: 1000000000,
    higherIsBetter: true,
    description: 'Total equity market capitalization in USD.',
  },
  {
    key: 'beta',
    label: '1Y Beta',
    shortLabel: 'Beta',
    category: 'Market',
    format: 'number',
    defaultOperator: 'lte',
    defaultValue: 1.2,
    step: 0.1,
    higherIsBetter: false,
    description: 'Historical price volatility relative to the broad market.',
  },
  {
    key: 'perf_1y',
    label: '1-Year Return (%)',
    shortLabel: '1Y Perf',
    category: 'Market',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 0,
    step: 5,
    higherIsBetter: true,
    description: 'Trailing 12-month share price performance.',
  },
  {
    key: 'perf_ytd',
    label: 'YTD Return (%)',
    shortLabel: 'YTD',
    category: 'Market',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 0,
    step: 5,
    higherIsBetter: true,
    description: 'Year-to-date share price performance.',
  },
  {
    key: 'price',
    label: 'Share Price ($)',
    shortLabel: 'Price',
    category: 'Market',
    format: 'currency',
    defaultOperator: 'gte',
    defaultValue: 10,
    step: 5,
    description: 'Latest closing or real-time share price in USD.',
  },
  {
    key: 'change_pct',
    label: 'Daily Change (%)',
    shortLabel: '1D %',
    category: 'Market',
    format: 'percent',
    defaultOperator: 'gte',
    defaultValue: 0,
    step: 0.5,
    description: 'Intraday or most recent session price change percentage.',
  },
];

export const METRIC_MAP: Record<MetricKey, MetricDefinition> = METRICS.reduce(
  (acc, m) => {
    acc[m.key] = m;
    return acc;
  },
  {} as Record<MetricKey, MetricDefinition>
);

export const VALID_METRIC_KEYS = new Set<string>(METRICS.map((m) => m.key));

export const OPERATOR_LABELS: Record<FilterOperator, string> = {
  gte: '≥',
  lte: '≤',
  gt: '>',
  lt: '<',
  between: 'Between',
};

export function formatMetricValue(key: MetricKey, value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const def = METRIC_MAP[key];
  if (!def) return String(value);

  switch (def.format) {
    case 'currency':
      return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    case 'percent':
      return `${value >= 0 && (key === 'change_pct' || key === 'perf_1y' || key === 'perf_ytd') ? '+' : ''}${value.toFixed(1)}%`;
    case 'ratio':
      return `${value.toFixed(1)}x`;
    case 'score':
      return `${Math.round(value)}`;
    case 'market_cap':
      return formatMarketCap(value);
    case 'number':
      return value.toFixed(2);
    default:
      return value.toFixed(2);
  }
}

export function formatMarketCap(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(0)}M`;
  return `$${value.toLocaleString('en-US')}`;
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: value >= 1000 ? 0 : 2,
  }).format(value);
}
