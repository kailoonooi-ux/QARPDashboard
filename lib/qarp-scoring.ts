import type { FilterRule, Stock } from './types';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function linearScore(
  value: number | null | undefined,
  low: number,
  high: number,
  maxPoints: number,
  invert = false
): number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return maxPoints * 0.35; // neutral partial credit when a single field is unavailable
  }
  const ratio = clamp((value - low) / (high - low), 0, 1);
  return (invert ? 1 - ratio : ratio) * maxPoints;
}

export interface QarpScoreBreakdown {
  quality_score: number;
  value_score: number;
  qarp_score: number;
}

/**
 * Transparent QARP Composite Scoring Model (0 - 100):
 * - Quality Pillar (0 - 50): ROIC (14), ROE (8), Operating Margin (9), Gross Margin (6), FCF Margin (7), Balance Sheet (6)
 * - Valuation Pillar (0 - 50): P/E (16), EV/EBITDA (12), FCF Yield (12), PEG (10)
 */
export function computeQarpScore(stock: Partial<Stock>): QarpScoreBreakdown {
  // Quality Pillar (50 pts max)
  const roicPts = linearScore(stock.roic, 4, 28, 14);
  const roePts = linearScore(stock.roe, 6, 35, 8);
  const opMarginPts = linearScore(stock.operating_margin, 5, 32, 9);
  const grossMarginPts = linearScore(stock.gross_margin, 20, 72, 6);
  const fcfMarginPts = linearScore(stock.fcf_margin, 3, 28, 7);

  const dePts =
    stock.debt_to_equity !== null && stock.debt_to_equity !== undefined && stock.debt_to_equity >= 0
      ? linearScore(stock.debt_to_equity, 0.15, 2.2, 4, true)
      : 1.5;
  const crPts =
    stock.current_ratio !== null && stock.current_ratio !== undefined
      ? linearScore(stock.current_ratio, 0.8, 2.2, 2)
      : 0.8;

  const qualityRaw = roicPts + roePts + opMarginPts + grossMarginPts + fcfMarginPts + dePts + crPts;

  // Valuation Pillar (50 pts max)
  // Guard against negative/loss-making multiples receiving high value scores
  const pePts =
    stock.pe_ratio !== null && stock.pe_ratio !== undefined && stock.pe_ratio > 0
      ? linearScore(stock.pe_ratio, 10, 42, 16, true)
      : 1;

  const evEbitdaPts =
    stock.ev_ebitda !== null && stock.ev_ebitda !== undefined && stock.ev_ebitda > 0
      ? linearScore(stock.ev_ebitda, 6, 28, 12, true)
      : 2;

  const fcfYieldPts =
    stock.fcf_yield !== null && stock.fcf_yield !== undefined
      ? linearScore(stock.fcf_yield, 0.5, 7.5, 12)
      : 3;

  const pegPts =
    stock.peg_ratio !== null && stock.peg_ratio !== undefined && stock.peg_ratio > 0
      ? linearScore(stock.peg_ratio, 0.5, 3.0, 10, true)
      : 3;

  const valueRaw = pePts + evEbitdaPts + fcfYieldPts + pegPts;

  const quality_score = Math.round(clamp(qualityRaw, 0, 50));
  const value_score = Math.round(clamp(valueRaw, 0, 50));
  const qarp_score = clamp(quality_score + value_score, 0, 100);

  return { quality_score, value_score, qarp_score };
}

export function matchesRule(stock: Stock, rule: FilterRule): boolean {
  const val = stock[rule.metric];
  if (val === null || val === undefined || typeof val !== 'number' || Number.isNaN(val)) {
    return false;
  }
  switch (rule.operator) {
    case 'gte':
      return val >= rule.value;
    case 'lte':
      return val <= rule.value;
    case 'gt':
      return val > rule.value;
    case 'lt':
      return val < rule.value;
    case 'between': {
      const upper = rule.valueMax ?? rule.value;
      return val >= rule.value && val <= upper;
    }
    default:
      return true;
  }
}

export function filterStocks(
  stocks: Stock[],
  rules: FilterRule[],
  sectors: string[],
  search: string
): Stock[] {
  const q = search.trim().toLowerCase();
  const sectorSet = sectors.length > 0 ? new Set(sectors) : null;

  return stocks.filter((stock) => {
    if (q) {
      const hit =
        stock.symbol.toLowerCase().includes(q) ||
        stock.name.toLowerCase().includes(q) ||
        (stock.sector?.toLowerCase().includes(q) ?? false) ||
        (stock.industry?.toLowerCase().includes(q) ?? false);
      if (!hit) return false;
    }

    if (sectorSet && (!stock.sector || !sectorSet.has(stock.sector))) {
      return false;
    }

    for (const rule of rules) {
      if (!matchesRule(stock, rule)) return false;
    }

    return true;
  });
}

export function computeMedian(values: Array<number | null | undefined>): number | null {
  const valid = values
    .filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 0 ? (valid[mid - 1] + valid[mid]) / 2 : valid[mid];
}
