'use client';

import { useEffect, useState } from 'react';
import {
  Briefcase,
  Check,
  ExternalLink,
  Loader2,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { formatMarketCap, formatMetricValue } from '@/lib/metrics';
import type { AIStockThesis, Stock } from '@/lib/types';

interface StockDrawerProps {
  stock: Stock | null;
  inPortfolio: boolean;
  groqConfigured: boolean;
  onClose: () => void;
  onTogglePortfolio: (stock: Stock) => void;
}

export function StockDrawer({
  stock,
  inPortfolio,
  groqConfigured,
  onClose,
  onTogglePortfolio,
}: StockDrawerProps) {
  const [thesis, setThesis] = useState<AIStockThesis | null>(null);
  const [loadingThesis, setLoadingThesis] = useState(false);
  const [thesisError, setThesisError] = useState<string | null>(null);

  useEffect(() => {
    if (!stock) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stock, onClose]);

  if (!stock) return null;

  const generateThesis = async () => {
    setLoadingThesis(true);
    setThesisError(null);
    try {
      const res = await fetch('/api/ai/stock-thesis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stock }),
      });
      const data = await res.json();
      if (!res.ok) {
        setThesisError(data.error || 'Failed to generate AI QARP thesis.');
      } else {
        setThesis(data.thesis as AIStockThesis);
      }
    } catch {
      setThesisError('Network error while contacting Groq AI.');
    } finally {
      setLoadingThesis(false);
    }
  };

  const scoreClass =
    stock.qarp_score >= 70 ? 'high' : stock.qarp_score >= 52 ? 'mid' : 'low';

  return (
    <div className="drawer-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="mono" style={{ fontSize: 20, fontWeight: 700 }}>
                {stock.symbol}
              </span>
              {stock.exchange && (
                <span className="ticker-exchange">{stock.exchange}</span>
              )}
              <span className={`score-pill ${scoreClass}`}>
                QARP {stock.qarp_score}
              </span>
            </div>
            <h2
              className="serif"
              style={{ margin: '4px 0 2px', fontSize: 21, fontWeight: 600 }}
            >
              {stock.name}
            </h2>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              {stock.sector ?? 'Unknown Sector'}
              {stock.industry ? ` · ${stock.industry}` : ''}
            </div>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close stock details"
          >
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          {/* Price + Quick Action Row */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              padding: '12px 14px',
              background: 'var(--bg-hover)',
              border: '1px solid var(--border-hairline)',
              borderRadius: 'var(--radius-md)',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                <span className="mono" style={{ fontSize: 24, fontWeight: 700 }}>
                  {formatMetricValue('price', stock.price)}
                </span>
                <span
                  className={`mono ${(stock.change_pct ?? 0) >= 0 ? 'pos' : 'neg'}`}
                  style={{ fontSize: 13, fontWeight: 600 }}
                >
                  {formatMetricValue('change_pct', stock.change_pct)}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                Market Cap {formatMarketCap(stock.market_cap)} · 1Y{' '}
                <span className={(stock.perf_1y ?? 0) >= 0 ? 'pos' : 'neg'}>
                  {formatMetricValue('perf_1y', stock.perf_1y)}
                </span>
              </div>
            </div>

            <button
              id="drawer-toggle-portfolio"
              type="button"
              className={`btn ${inPortfolio ? 'btn-emerald' : 'btn-primary'}`}
              onClick={() => onTogglePortfolio(stock)}
            >
              {inPortfolio ? (
                <>
                  <Check size={15} /> In Model Portfolio
                </>
              ) : (
                <>
                  <Plus size={15} /> Add to Portfolio
                </>
              )}
            </button>
          </div>

          {/* QARP Score Pillar Breakdown */}
          <div
            style={{
              border: '1px solid var(--border-hairline)',
              borderRadius: 'var(--radius-md)',
              padding: '13px 15px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
              }}
            >
              <span className="metric-group-title" style={{ margin: 0 }}>
                QARP Score Decomposition
              </span>
              <span className="mono" style={{ fontWeight: 700, fontSize: 13 }}>
                {stock.qarp_score} / 100
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 12,
                    marginBottom: 4,
                  }}
                >
                  <span>Quality Pillar (ROIC, ROE, Margins, FCF, Balance Sheet)</span>
                  <strong className="mono pos">{stock.quality_score} / 50</strong>
                </div>
                <div className="mini-bar-track" style={{ height: 7 }}>
                  <div
                    className="mini-bar-fill quality"
                    style={{ width: `${(stock.quality_score / 50) * 100}%` }}
                  />
                </div>
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 12,
                    marginBottom: 4,
                  }}
                >
                  <span>Valuation Pillar (P/E, EV/EBITDA, PEG, FCF Yield)</span>
                  <strong className="mono" style={{ color: 'var(--navy)' }}>
                    {stock.value_score} / 50
                  </strong>
                </div>
                <div className="mini-bar-track" style={{ height: 7 }}>
                  <div
                    className="mini-bar-fill value"
                    style={{ width: `${(stock.value_score / 50) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 4-Quadrant Fundamentals */}
          <div className="metric-grid-2">
            <div className="metric-group">
              <h3 className="metric-group-title">Quality & Profitability</h3>
              <div className="metric-kv">
                <span>ROIC</span>
                <strong className="mono">{formatMetricValue('roic', stock.roic)}</strong>
              </div>
              <div className="metric-kv">
                <span>ROE</span>
                <strong className="mono">{formatMetricValue('roe', stock.roe)}</strong>
              </div>
              <div className="metric-kv">
                <span>Gross Margin</span>
                <strong className="mono">{formatMetricValue('gross_margin', stock.gross_margin)}</strong>
              </div>
              <div className="metric-kv">
                <span>Operating Margin</span>
                <strong className="mono">{formatMetricValue('operating_margin', stock.operating_margin)}</strong>
              </div>
              <div className="metric-kv">
                <span>FCF Margin</span>
                <strong className="mono">{formatMetricValue('fcf_margin', stock.fcf_margin)}</strong>
              </div>
            </div>

            <div className="metric-group">
              <h3 className="metric-group-title">Valuation Multiples</h3>
              <div className="metric-kv">
                <span>P/E (TTM)</span>
                <strong className="mono">{formatMetricValue('pe_ratio', stock.pe_ratio)}</strong>
              </div>
              <div className="metric-kv">
                <span>EV / EBITDA</span>
                <strong className="mono">{formatMetricValue('ev_ebitda', stock.ev_ebitda)}</strong>
              </div>
              <div className="metric-kv">
                <span>PEG Ratio</span>
                <strong className="mono">{formatMetricValue('peg_ratio', stock.peg_ratio)}</strong>
              </div>
              <div className="metric-kv">
                <span>FCF Yield</span>
                <strong className="mono">{formatMetricValue('fcf_yield', stock.fcf_yield)}</strong>
              </div>
              <div className="metric-kv">
                <span>Price / FCF</span>
                <strong className="mono">{formatMetricValue('p_fcf', stock.p_fcf)}</strong>
              </div>
            </div>

            <div className="metric-group">
              <h3 className="metric-group-title">Balance Sheet Health</h3>
              <div className="metric-kv">
                <span>Debt / Equity</span>
                <strong className="mono">{formatMetricValue('debt_to_equity', stock.debt_to_equity)}</strong>
              </div>
              <div className="metric-kv">
                <span>Current Ratio</span>
                <strong className="mono">{formatMetricValue('current_ratio', stock.current_ratio)}</strong>
              </div>
              <div className="metric-kv">
                <span>ROA</span>
                <strong className="mono">{formatMetricValue('roa', stock.roa)}</strong>
              </div>
              <div className="metric-kv">
                <span>Free Cash Flow</span>
                <strong className="mono">{formatMarketCap(stock.free_cash_flow)}</strong>
              </div>
            </div>

            <div className="metric-group">
              <h3 className="metric-group-title">Growth, Income & Risk</h3>
              <div className="metric-kv">
                <span>Revenue Growth YoY</span>
                <strong className="mono">{formatMetricValue('revenue_growth', stock.revenue_growth)}</strong>
              </div>
              <div className="metric-kv">
                <span>EPS Growth YoY</span>
                <strong className="mono">{formatMetricValue('eps_growth', stock.eps_growth)}</strong>
              </div>
              <div className="metric-kv">
                <span>Dividend Yield</span>
                <strong className="mono">{formatMetricValue('dividend_yield', stock.dividend_yield)}</strong>
              </div>
              <div className="metric-kv">
                <span>1Y Beta</span>
                <strong className="mono">{formatMetricValue('beta', stock.beta)}</strong>
              </div>
            </div>
          </div>

          {/* Groq AI QARP Research Memo */}
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
              }}
            >
              <span className="panel-title">
                <Sparkles size={15} /> Groq AI QARP Research Memo
              </span>
              <button
                id="drawer-generate-thesis"
                type="button"
                className="btn btn-primary btn-sm"
                onClick={generateThesis}
                disabled={loadingThesis}
              >
                {loadingThesis ? (
                  <>
                    <Loader2 size={14} className="spin" /> Analyzing...
                  </>
                ) : (
                  <>
                    <Sparkles size={14} /> {thesis ? 'Regenerate Memo' : 'Generate QARP Thesis'}
                  </>
                )}
              </button>
            </div>

            {!groqConfigured && !thesis && !thesisError && (
              <div className="setup-hint">
                Groq AI is ready to activate. Set <code>GROQ_API_KEY</code> in your Vercel Project
                Environment Variables to unlock instant QARP fundamental memos, natural-language
                screening, and portfolio critiques.
              </div>
            )}

            {thesisError && <div className="setup-hint">{thesisError}</div>}

            {thesis && (
              <div className="ai-memo-card">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <span className="status-chip ready">{thesis.verdict}</span>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>
                    Conviction {thesis.convictionScore}/10
                  </span>
                </div>
                <strong style={{ fontSize: 13.5, lineHeight: 1.4 }}>{thesis.headline}</strong>
                <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                  <strong>Moat & Quality:</strong> {thesis.moatAndQuality}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                  <strong>Valuation View:</strong> {thesis.valuationView}
                </div>
                {thesis.keyRisks?.length > 0 && (
                  <div>
                    <strong style={{ fontSize: 12, color: 'var(--crimson)' }}>Key Risks</strong>
                    <ul>
                      {thesis.keyRisks.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {thesis.catalysts?.length > 0 && (
                  <div>
                    <strong style={{ fontSize: 12, color: 'var(--emerald)' }}>Catalysts</strong>
                    <ul>
                      {thesis.catalysts.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* External Primary Verification Links */}
          <div
            style={{
              paddingTop: 12,
              borderTop: '1px solid var(--border-hairline)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 12, color: 'var(--ink-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Briefcase size={13} /> Cross-check filings & charts:
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <a
                className="btn btn-xs"
                href={`https://stockanalysis.com/stocks/${stock.symbol.toLowerCase()}/`}
                target="_blank"
                rel="noopener noreferrer"
              >
                StockAnalysis <ExternalLink size={11} />
              </a>
              <a
                className="btn btn-xs"
                href={`https://finviz.com/quote.ashx?t=${encodeURIComponent(stock.symbol)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Finviz <ExternalLink size={11} />
              </a>
              <a
                className="btn btn-xs"
                href={`https://www.tradingview.com/symbols/${encodeURIComponent(stock.symbol)}/`}
                target="_blank"
                rel="noopener noreferrer"
              >
                TradingView <ExternalLink size={11} />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
