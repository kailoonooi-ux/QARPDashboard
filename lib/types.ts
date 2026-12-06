export type MetricKey =
  | 'qarp_score'
  | 'quality_score'
  | 'value_score'
  | 'price'
  | 'change_pct'
  | 'market_cap'
  | 'pe_ratio'
  | 'peg_ratio'
  | 'pb_ratio'
  | 'ps_ratio'
  | 'ev_ebitda'
  | 'p_fcf'
  | 'fcf_yield'
  | 'roe'
  | 'roic'
  | 'roa'
  | 'gross_margin'
  | 'operating_margin'
  | 'net_margin'
  | 'fcf_margin'
  | 'debt_to_equity'
  | 'current_ratio'
  | 'revenue_growth'
  | 'eps_growth'
  | 'dividend_yield'
  | 'beta'
  | 'perf_1y'
  | 'perf_ytd';

export type FilterOperator = 'gte' | 'lte' | 'gt' | 'lt' | 'between';

export interface FilterRule {
  id: string;
  metric: MetricKey;
  operator: FilterOperator;
  value: number;
  valueMax?: number;
}

export interface Stock {
  symbol: string;
  name: string;
  exchange: string | null;
  sector: string | null;
  industry: string | null;
  price: number | null;
  change_pct: number | null;
  market_cap: number | null;
  pe_ratio: number | null;
  peg_ratio: number | null;
  pb_ratio: number | null;
  ps_ratio: number | null;
  ev_ebitda: number | null;
  p_fcf: number | null;
  fcf_yield: number | null;
  roe: number | null;
  roic: number | null;
  roa: number | null;
  gross_margin: number | null;
  operating_margin: number | null;
  net_margin: number | null;
  fcf_margin: number | null;
  debt_to_equity: number | null;
  current_ratio: number | null;
  revenue_growth: number | null;
  eps_growth: number | null;
  free_cash_flow: number | null;
  dividend_yield: number | null;
  beta: number | null;
  perf_1y: number | null;
  perf_ytd: number | null;
  quality_score: number;
  value_score: number;
  qarp_score: number;
  updated_at: string;
}

export interface FilterPreset {
  id: string;
  name: string;
  description: string;
  category: 'preset' | 'custom' | 'ai';
  is_default: boolean;
  rules: FilterRule[];
  sectors: string[];
  sort_by: MetricKey;
  sort_dir: 'asc' | 'desc';
  created_at: string;
  updated_at: string;
}

export interface PortfolioHolding {
  id: string;
  portfolio_id: string;
  symbol: string;
  weight: number;
  notes: string;
  added_at: string;
  stock?: Stock;
}

export interface Portfolio {
  id: string;
  name: string;
  description: string;
  capital: number;
  created_at: string;
  updated_at: string;
  holdings: PortfolioHolding[];
}

export interface SyncLog {
  id: number;
  provider: string;
  status: 'success' | 'error';
  stocks_synced: number;
  duration_ms: number;
  message: string | null;
  created_at: string;
}

export interface AIScreenResult {
  name: string;
  description: string;
  rules: FilterRule[];
  sectors: string[];
  sort_by: MetricKey;
  sort_dir: 'asc' | 'desc';
  rationale: string;
}

export interface AIStockThesis {
  verdict: 'Strong QARP' | 'Fair QARP' | 'Quality but Expensive' | 'Value Trap Risk' | 'Speculative';
  headline: string;
  moatAndQuality: string;
  valuationView: string;
  keyRisks: string[];
  catalysts: string[];
  convictionScore: number;
}

export interface AIPortfolioReview {
  overallGrade: string;
  summary: string;
  strengths: string[];
  risks: string[];
  suggestions: Array<{
    action: 'Add' | 'Trim' | 'Replace' | 'Rebalance';
    symbol: string;
    detail: string;
  }>;
}
