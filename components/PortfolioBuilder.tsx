'use client';

import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Download,
  Loader2,
  Plus,
  Save,
  Scale,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatCurrency, formatMetricValue } from '@/lib/metrics';
import type { AIPortfolioReview, Portfolio, Stock } from '@/lib/types';

interface PortfolioBuilderProps {
  portfolios: Portfolio[];
  activePortfolioId: string | null;
  allStocks: Stock[];
  screenedStocks: Stock[];
  groqConfigured: boolean;
  onSelectPortfolio: (id: string) => void;
  onCreatePortfolio: (name: string, capital: number) => Promise<void>;
  onSavePortfolio: (
    id: string,
    payload: {
      name: string;
      description: string;
      capital: number;
      holdings: Array<{ symbol: string; weight: number; notes: string }>;
    }
  ) => Promise<boolean>;
  onDeletePortfolio: (id: string) => Promise<void>;
  onSelectStock: (stock: Stock) => void;
}

const SECTOR_COLORS = [
  '#0f6d50',
  '#1b4d7e',
  '#3b7a57',
  '#466c95',
  '#a65e0b',
  '#6c757d',
  '#2c6e63',
  '#52616b',
];

export function PortfolioBuilder({
  portfolios,
  activePortfolioId,
  allStocks,
  screenedStocks,
  groqConfigured,
  onSelectPortfolio,
  onCreatePortfolio,
  onSavePortfolio,
  onDeletePortfolio,
  onSelectStock,
}: PortfolioBuilderProps) {
  const activePortfolio = useMemo(
    () => portfolios.find((p) => p.id === activePortfolioId) ?? portfolios[0] ?? null,
    [portfolios, activePortfolioId]
  );

  const stockMap = useMemo(() => {
    const map = new Map<string, Stock>();
    for (const s of allStocks) map.set(s.symbol, s);
    return map;
  }, [allStocks]);

  const [newPortfolioName, setNewPortfolioName] = useState('');
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [review, setReview] = useState<AIPortfolioReview | null>(null);
  const [loadingReview, setLoadingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Local editable draft synced when portfolio changes
  const [draftKey, setDraftKey] = useState<string>('');
  const [draftCapital, setDraftCapital] = useState<number>(100000);
  const [draftName, setDraftName] = useState<string>('');
  const [draftHoldings, setDraftHoldings] = useState<
    Array<{ symbol: string; weight: number; notes: string }>
  >([]);
  const [dirty, setDirty] = useState(false);

  const currentSyncKey = activePortfolio
    ? `${activePortfolio.id}:${activePortfolio.updated_at}:${activePortfolio.holdings
        .map((h) => `${h.symbol}=${h.weight}`)
        .join(',')}`
    : '';

  if (activePortfolio && draftKey !== currentSyncKey) {
    setDraftKey(currentSyncKey);
    setDraftCapital(activePortfolio.capital);
    setDraftName(activePortfolio.name);
    setDraftHoldings(
      activePortfolio.holdings.map((h) => ({
        symbol: h.symbol,
        weight: Number(h.weight),
        notes: h.notes ?? '',
      }))
    );
    setDirty(false);
    setReview(null);
    setReviewError(null);
  }

  const totalWeight = useMemo(
    () => draftHoldings.reduce((acc, h) => acc + (Number.isFinite(h.weight) ? h.weight : 0), 0),
    [draftHoldings]
  );

  // Weighted fundamental metrics
  const analytics = useMemo(() => {
    const normDenom = totalWeight > 0 ? totalWeight : 1;
    const weightedAvg = (getter: (s: Stock) => number | null | undefined) => {
      let sum = 0;
      let weightSum = 0;
      for (const h of draftHoldings) {
        const s = stockMap.get(h.symbol);
        const val = s ? getter(s) : null;
        if (val !== null && val !== undefined && Number.isFinite(val) && h.weight > 0) {
          sum += val * h.weight;
          weightSum += h.weight;
        }
      }
      return weightSum > 0 ? sum / weightSum : null;
    };

    const sectorTotals = new Map<string, number>();
    for (const h of draftHoldings) {
      const s = stockMap.get(h.symbol);
      const sec = s?.sector ?? 'Other';
      sectorTotals.set(sec, (sectorTotals.get(sec) ?? 0) + (h.weight / normDenom) * 100);
    }

    const sectorData = Array.from(sectorTotals.entries())
      .map(([sector, pct]) => ({ sector, pct: Number(pct.toFixed(1)) }))
      .sort((a, b) => b.pct - a.pct);

    return {
      qarpScore: weightedAvg((s) => s.qarp_score),
      roic: weightedAvg((s) => s.roic),
      roe: weightedAvg((s) => s.roe),
      pe: weightedAvg((s) => (s.pe_ratio && s.pe_ratio > 0 ? s.pe_ratio : null)),
      evEbitda: weightedAvg((s) => (s.ev_ebitda && s.ev_ebitda > 0 ? s.ev_ebitda : null)),
      fcfYield: weightedAvg((s) => s.fcf_yield),
      divYield: weightedAvg((s) => s.dividend_yield),
      beta: weightedAvg((s) => s.beta),
      perf1y: weightedAvg((s) => s.perf_1y),
      sectorData,
    };
  }, [draftHoldings, stockMap, totalWeight]);

  const searchMatches = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    if (!q) return [];
    const existing = new Set(draftHoldings.map((h) => h.symbol));
    return allStocks
      .filter(
        (s) =>
          !existing.has(s.symbol) &&
          (s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [addSearch, allStocks, draftHoldings]);

  const updateWeight = (symbol: string, weight: number) => {
    setDraftHoldings((prev) =>
      prev.map((h) =>
        h.symbol === symbol
          ? { ...h, weight: Math.max(0, Math.min(100, Number(weight.toFixed(2)))) }
          : h
      )
    );
    setDirty(true);
  };

  const removeHolding = (symbol: string) => {
    setDraftHoldings((prev) => prev.filter((h) => h.symbol !== symbol));
    setDirty(true);
  };

  const addSymbol = (symbol: string) => {
    if (draftHoldings.some((h) => h.symbol === symbol)) return;
    const remaining = Math.max(0, Number((100 - totalWeight).toFixed(1)));
    const defaultW = remaining > 0 ? Math.min(10, remaining) : 5;
    setDraftHoldings((prev) => [...prev, { symbol, weight: defaultW, notes: '' }]);
    setAddSearch('');
    setDirty(true);
  };

  const applyEqualWeight = () => {
    if (draftHoldings.length === 0) return;
    const w = Number((100 / draftHoldings.length).toFixed(2));
    setDraftHoldings((prev) =>
      prev.map((h, i) => ({
        ...h,
        weight:
          i === prev.length - 1
            ? Number((100 - w * (prev.length - 1)).toFixed(2))
            : w,
      }))
    );
    setDirty(true);
  };

  const applyQarpWeight = () => {
    if (draftHoldings.length === 0) return;
    const scores = draftHoldings.map((h) => Math.max(1, stockMap.get(h.symbol)?.qarp_score ?? 50));
    const total = scores.reduce((a, b) => a + b, 0);
    let running = 0;
    setDraftHoldings((prev) =>
      prev.map((h, i) => {
        if (i === prev.length - 1) {
          return { ...h, weight: Number(Math.max(0, 100 - running).toFixed(2)) };
        }
        const w = Number(((scores[i] / total) * 100).toFixed(2));
        running += w;
        return { ...h, weight: w };
      })
    );
    setDirty(true);
  };

  const normalizeWeights = () => {
    if (draftHoldings.length === 0 || totalWeight <= 0) return;
    let running = 0;
    setDraftHoldings((prev) =>
      prev.map((h, i) => {
        if (i === prev.length - 1) {
          return { ...h, weight: Number(Math.max(0, 100 - running).toFixed(2)) };
        }
        const w = Number(((h.weight / totalWeight) * 100).toFixed(2));
        running += w;
        return { ...h, weight: w };
      })
    );
    setDirty(true);
  };

  const handleSave = async () => {
    if (!activePortfolio) return;
    setSaving(true);
    try {
      const ok = await onSavePortfolio(activePortfolio.id, {
        name: draftName.trim() || activePortfolio.name,
        description: activePortfolio.description,
        capital: draftCapital > 0 ? draftCapital : 100000,
        holdings: draftHoldings,
      });
      if (ok) {
        setDirty(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPortfolioName.trim()) return;
    setCreating(true);
    try {
      await onCreatePortfolio(newPortfolioName.trim(), 100000);
      setNewPortfolioName('');
    } finally {
      setCreating(false);
    }
  };

  const handleExportCsv = () => {
    if (!activePortfolio) return;
    const header = [
      'Symbol',
      'Name',
      'Sector',
      'Weight (%)',
      'Allocation ($)',
      'Est. Shares',
      'Price ($)',
      'QARP Score',
      'ROIC (%)',
      'P/E',
      'FCF Yield (%)',
    ];
    const rows = draftHoldings.map((h) => {
      const s = stockMap.get(h.symbol);
      const dollars = (draftCapital * h.weight) / 100;
      const shares = s?.price ? dollars / s.price : 0;
      return [
        h.symbol,
        `"${(s?.name ?? '').replace(/"/g, '""')}"`,
        `"${s?.sector ?? ''}"`,
        h.weight.toFixed(2),
        dollars.toFixed(2),
        shares.toFixed(2),
        s?.price?.toFixed(2) ?? '',
        s?.qarp_score ?? '',
        s?.roic?.toFixed(1) ?? '',
        s?.pe_ratio?.toFixed(1) ?? '',
        s?.fcf_yield?.toFixed(1) ?? '',
      ].join(',');
    });
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draftName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'model-portfolio'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAiReview = async () => {
    if (!activePortfolio || draftHoldings.length === 0) return;
    setLoadingReview(true);
    setReviewError(null);
    try {
      const heldSet = new Set(draftHoldings.map((h) => h.symbol));
      const payloadHoldings = draftHoldings.map((h) => {
        const s = stockMap.get(h.symbol);
        return {
          symbol: h.symbol,
          name: s?.name,
          sector: s?.sector,
          weightPct: h.weight,
          qarpScore: s?.qarp_score,
          roic: s?.roic,
          pe: s?.pe_ratio,
          fcfYield: s?.fcf_yield,
          debtToEquity: s?.debt_to_equity,
          beta: s?.beta,
        };
      });
      const topCandidates = screenedStocks
        .filter((s) => !heldSet.has(s.symbol))
        .slice(0, 10)
        .map((s) => ({
          symbol: s.symbol,
          name: s.name,
          sector: s.sector,
          qarpScore: s.qarp_score,
          roic: s.roic,
          pe: s.pe_ratio,
          fcfYield: s.fcf_yield,
        }));

      const res = await fetch('/api/ai/portfolio-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          portfolioName: draftName,
          capital: draftCapital,
          metrics: analytics,
          holdings: payloadHoldings,
          topCandidates,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReviewError(data.error || 'Failed to generate AI review.');
      } else {
        setReview(data.review as AIPortfolioReview);
      }
    } catch {
      setReviewError('Network error contacting Groq AI.');
    } finally {
      setLoadingReview(false);
    }
  };

  return (
    <div>
      {/* Portfolio Selector & Create Bar */}
      <div className="portfolio-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <select
            id="portfolio-selector"
            className="select"
            value={activePortfolio?.id ?? ''}
            onChange={(e) => onSelectPortfolio(e.target.value)}
            style={{ minWidth: 230, fontWeight: 700 }}
          >
            {portfolios.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.holdings.length} stocks)
              </option>
            ))}
          </select>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12.5,
              fontWeight: 600,
              color: 'var(--ink-secondary)',
            }}
          >
            Target Capital ($)
            <input
              id="portfolio-capital-input"
              type="number"
              min={1000}
              step={5000}
              className="input mono"
              style={{ width: 124 }}
              value={draftCapital}
              onChange={(e) => {
                setDraftCapital(Math.max(0, Number(e.target.value)));
                setDirty(true);
              }}
            />
          </label>
        </div>

        <form onSubmit={handleCreate} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input
            id="new-portfolio-name"
            type="text"
            className="input"
            placeholder="New portfolio name..."
            value={newPortfolioName}
            onChange={(e) => setNewPortfolioName(e.target.value)}
            style={{ width: 190 }}
          />
          <button
            id="create-portfolio-btn"
            type="submit"
            className="btn btn-sm"
            disabled={creating || !newPortfolioName.trim()}
          >
            <Plus size={14} /> Create
          </button>
          {portfolios.length > 1 && activePortfolio && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => onDeletePortfolio(activePortfolio.id)}
              title="Delete active portfolio"
            >
              <Trash2 size={14} />
            </button>
          )}
        </form>
      </div>

      {/* Weighted Fundamentals KPI Strip */}
      <div className="kpi-strip">
        <div className="kpi-card">
          <div className="kpi-label">Weighted QARP Score</div>
          <div className="kpi-value">
            {analytics.qarpScore !== null ? `${analytics.qarpScore.toFixed(1)}` : '—'}
          </div>
          <div className="kpi-sub">
            Allocated: <span className="mono">{totalWeight.toFixed(1)}%</span>
            {Math.abs(totalWeight - 100) > 0.2 && draftHoldings.length > 0 && (
              <span style={{ color: 'var(--amber)', marginLeft: 6 }}>(target 100%)</span>
            )}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Weighted ROIC / ROE</div>
          <div className="kpi-value">
            {analytics.roic !== null ? `${analytics.roic.toFixed(1)}%` : '—'}
          </div>
          <div className="kpi-sub">
            ROE: {analytics.roe !== null ? `${analytics.roe.toFixed(1)}%` : '—'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Weighted P/E</div>
          <div className="kpi-value">
            {analytics.pe !== null ? `${analytics.pe.toFixed(1)}x` : '—'}
          </div>
          <div className="kpi-sub">
            EV/EBITDA: {analytics.evEbitda !== null ? `${analytics.evEbitda.toFixed(1)}x` : '—'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">FCF / Div Yield</div>
          <div className="kpi-value">
            {analytics.fcfYield !== null ? `${analytics.fcfYield.toFixed(2)}%` : '—'}
          </div>
          <div className="kpi-sub">
            Dividend: {analytics.divYield !== null ? `${analytics.divYield.toFixed(2)}%` : '—'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Beta / 1Y Perf</div>
          <div className="kpi-value">
            {analytics.beta !== null ? analytics.beta.toFixed(2) : '—'}
          </div>
          <div className="kpi-sub">
            1Y Return:{' '}
            <span className={(analytics.perf1y ?? 0) >= 0 ? 'pos' : 'neg'}>
              {analytics.perf1y !== null ? `${analytics.perf1y >= 0 ? '+' : ''}${analytics.perf1y.toFixed(1)}%` : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-Col Portfolio Studio */}
      <div className="portfolio-layout">
        {/* Holdings Table Panel */}
        <div className="panel">
          <div className="panel-header" style={{ flexWrap: 'wrap' }}>
            <h2 className="panel-title">
              Model Holdings ({draftHoldings.length})
            </h2>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-xs"
                onClick={applyEqualWeight}
                disabled={draftHoldings.length === 0}
              >
                <Scale size={12} /> Equal Weight
              </button>
              <button
                type="button"
                className="btn btn-xs"
                onClick={applyQarpWeight}
                disabled={draftHoldings.length === 0}
              >
                QARP-Score Weight
              </button>
              <button
                type="button"
                className="btn btn-xs"
                onClick={normalizeWeights}
                disabled={draftHoldings.length === 0 || totalWeight <= 0}
              >
                Normalize 100%
              </button>
              <button
                type="button"
                className="btn btn-xs"
                onClick={handleExportCsv}
                disabled={draftHoldings.length === 0}
              >
                <Download size={12} /> CSV
              </button>
              <button
                id="save-portfolio-btn"
                type="button"
                className={`btn btn-xs ${dirty ? 'btn-emerald' : 'btn-primary'}`}
                onClick={handleSave}
                disabled={saving || !dirty}
              >
                <Save size={12} /> {saving ? 'Saving...' : dirty ? 'Save Portfolio' : 'Saved'}
              </button>
            </div>
          </div>

          {/* Quick-Add Ticker Bar */}
          <div
            style={{
              padding: '10px 16px',
              borderBottom: '1px solid var(--border-hairline)',
              position: 'relative',
            }}
          >
            <input
              id="portfolio-add-search"
              type="text"
              className="input"
              style={{ width: '100%' }}
              placeholder="Quick-add ticker or company to this model portfolio (e.g., MSFT, GOOGL, V)..."
              value={addSearch}
              onChange={(e) => setAddSearch(e.target.value)}
            />
            {searchMatches.length > 0 && (
              <div
                style={{
                  position: 'absolute',
                  left: 16,
                  right: 16,
                  top: 46,
                  zIndex: 25,
                  background: '#ffffff',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 'var(--radius-md)',
                  boxShadow: 'var(--shadow-md)',
                  overflow: 'hidden',
                }}
              >
                {searchMatches.map((s) => (
                  <button
                    key={s.symbol}
                    type="button"
                    onClick={() => addSymbol(s.symbol)}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      border: 'none',
                      borderBottom: '1px solid var(--border-hairline)',
                      background: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span>
                      <strong className="mono">{s.symbol}</strong>{' '}
                      <span className="muted" style={{ fontSize: 12 }}>
                        {s.name}
                      </span>
                    </span>
                    <span className="mono" style={{ fontSize: 12, color: 'var(--emerald)', fontWeight: 700 }}>
                      QARP {s.qarp_score} · + Add
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {draftHoldings.length === 0 ? (
            <div className="empty-state">
              <strong style={{ color: 'var(--ink-primary)' }}>
                Your model portfolio is currently empty
              </strong>
              <span style={{ maxWidth: 380 }}>
                Use the quick-add search bar above or click <strong>+ Portfolio</strong> on any
                equity in the QARP Screener to start constructing your model allocation.
              </span>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="left">Equity</th>
                    <th>QARP</th>
                    <th>Weight (%)</th>
                    <th>Capital ($)</th>
                    <th>Est. Shares</th>
                    <th>ROIC</th>
                    <th>P/E</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {draftHoldings.map((h) => {
                    const s = stockMap.get(h.symbol);
                    const allocation = (draftCapital * h.weight) / 100;
                    const shares = s?.price && s.price > 0 ? allocation / s.price : null;
                    return (
                      <tr
                        key={h.symbol}
                        onClick={() => {
                          if (s) onSelectStock(s);
                        }}
                      >
                        <td className="left">
                          <div className="ticker-cell">
                            <span className="ticker-symbol">{h.symbol}</span>
                            <span className="ticker-name">{s?.name ?? 'Unknown'}</span>
                          </div>
                        </td>
                        <td>
                          <span
                            className={`score-pill ${(s?.qarp_score ?? 0) >= 70 ? 'high' : 'mid'}`}
                          >
                            {s?.qarp_score ?? '—'}
                          </span>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="weight-control">
                            <input
                              type="range"
                              min={0}
                              max={40}
                              step={0.5}
                              className="weight-slider"
                              value={Math.min(40, h.weight)}
                              onChange={(e) => updateWeight(h.symbol, Number(e.target.value))}
                            />
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.5}
                              className="weight-input"
                              value={h.weight}
                              onChange={(e) => updateWeight(h.symbol, Number(e.target.value))}
                            />
                          </div>
                        </td>
                        <td className="mono">{formatCurrency(allocation)}</td>
                        <td className="mono">{shares !== null ? shares.toFixed(1) : '—'}</td>
                        <td className="mono">{formatMetricValue('roic', s?.roic)}</td>
                        <td className="mono">{formatMetricValue('pe_ratio', s?.pe_ratio)}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            onClick={() => removeHolding(h.symbol)}
                            aria-label={`Remove ${h.symbol}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Analytics & Groq Critic Stack */}
        <div className="sidebar-stack">
          {/* Sector Allocation Chart */}
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Sector Allocation</h3>
              <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {analytics.sectorData.length} sectors
              </span>
            </div>
            <div className="panel-body">
              {analytics.sectorData.length === 0 ? (
                <p className="ai-note" style={{ margin: 0 }}>
                  Add holdings to visualize sector diversification.
                </p>
              ) : (
                <div style={{ width: '100%', height: Math.max(180, analytics.sectorData.length * 36) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.sectorData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 6, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#efece4" horizontal={false} />
                      <XAxis type="number" unit="%" domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="sector"
                        width={118}
                        tick={{ fontSize: 11, fill: '#4a5562' }}
                      />
                      <Tooltip formatter={(v) => [`${v}%`, 'Weight']} />
                      <Bar dataKey="pct" radius={[0, 5, 5, 0]} barSize={18}>
                        {analytics.sectorData.map((entry, idx) => (
                          <Cell
                            key={entry.sector}
                            fill={SECTOR_COLORS[idx % SECTOR_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Groq AI Portfolio Critic */}
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <Sparkles size={15} /> Groq AI Portfolio Critic
              </h3>
              <button
                id="portfolio-ai-review-btn"
                type="button"
                className="btn btn-primary btn-xs"
                onClick={handleAiReview}
                disabled={loadingReview || draftHoldings.length === 0}
              >
                {loadingReview ? (
                  <>
                    <Loader2 size={13} className="spin" /> Reviewing...
                  </>
                ) : (
                  <>
                    <Sparkles size={13} /> Review Portfolio
                  </>
                )}
              </button>
            </div>
            <div className="panel-body">
              {!groqConfigured && !review && !reviewError && (
                <div className="setup-hint">
                  Configure <code>GROQ_API_KEY</code> in Vercel Environment Variables to run an
                  AI CIO critique of sector concentration, QARP balance, and candidate swaps.
                </div>
              )}

              {groqConfigured && !review && !reviewError && (
                <p className="ai-note" style={{ margin: 0 }}>
                  Click <strong>Review Portfolio</strong> to get an AI critique of your weighted
                  ROIC, valuation multiples, diversification, and top QARP swap ideas.
                </p>
              )}

              {reviewError && <div className="setup-hint">{reviewError}</div>}

              {review && (
                <div className="ai-memo-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>CIO Portfolio Assessment</strong>
                    <span className="score-pill high">Grade {review.overallGrade}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                    {review.summary}
                  </p>
                  {review.strengths?.length > 0 && (
                    <div>
                      <strong style={{ fontSize: 12, color: 'var(--emerald)' }}>Strengths</strong>
                      <ul>
                        {review.strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {review.risks?.length > 0 && (
                    <div>
                      <strong style={{ fontSize: 12, color: 'var(--crimson)' }}>Concentration & Risks</strong>
                      <ul>
                        {review.risks.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {review.suggestions?.length > 0 && (
                    <div>
                      <strong style={{ fontSize: 12, color: 'var(--navy)' }}>Actionable Suggestions</strong>
                      <ul>
                        {review.suggestions.map((sg, i) => (
                          <li key={i}>
                            <strong>
                              {sg.action} {sg.symbol}:
                            </strong>{' '}
                            {sg.detail}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
