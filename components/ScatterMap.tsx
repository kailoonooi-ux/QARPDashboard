'use client';

import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Cell,
  ReferenceArea,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { formatMarketCap } from '@/lib/metrics';
import type { Stock } from '@/lib/types';

interface ScatterMapProps {
  stocks: Stock[];
  portfolioSymbols: Set<string>;
  onSelectStock: (stock: Stock) => void;
}

type AxisMode = 'pillars' | 'fundamentals';

interface PlotPoint {
  x: number;
  y: number;
  z: number;
  symbol: string;
  name: string;
  sector: string;
  inPortfolio: boolean;
  stock: Stock;
}

export function ScatterMap({ stocks, portfolioSymbols, onSelectStock }: ScatterMapProps) {
  const [axisMode, setAxisMode] = useState<AxisMode>('pillars');

  const points = useMemo<PlotPoint[]>(() => {
    const out: PlotPoint[] = [];
    for (const s of stocks.slice(0, 250)) {
      if (axisMode === 'pillars') {
        out.push({
          x: s.value_score,
          y: s.quality_score,
          z: Math.max(40, Math.min(340, Math.sqrt((s.market_cap ?? 5e9) / 1e9) * 14)),
          symbol: s.symbol,
          name: s.name,
          sector: s.sector ?? 'Other',
          inPortfolio: portfolioSymbols.has(s.symbol),
          stock: s,
        });
      } else {
        if (
          s.pe_ratio === null ||
          s.roic === null ||
          s.pe_ratio <= 0 ||
          s.pe_ratio > 60 ||
          s.roic < -10 ||
          s.roic > 80
        ) {
          continue;
        }
        out.push({
          x: Number(s.pe_ratio.toFixed(1)),
          y: Number(s.roic.toFixed(1)),
          z: Math.max(40, Math.min(340, Math.sqrt((s.market_cap ?? 5e9) / 1e9) * 14)),
          symbol: s.symbol,
          name: s.name,
          sector: s.sector ?? 'Other',
          inPortfolio: portfolioSymbols.has(s.symbol),
          stock: s,
        });
      }
    }
    return out;
  }, [stocks, portfolioSymbols, axisMode]);

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Quality × Valuation Sweet-Spot Map</h2>
          <p className="ai-note" style={{ margin: '2px 0 0' }}>
            {axisMode === 'pillars'
              ? 'Top-right shaded zone highlights stocks scoring high on both Quality (≥ 32/50) and Valuation (≥ 30/50). Click any dot to inspect.'
              : 'Top-left shaded zone highlights classic QARP: High ROIC (≥ 15%) at a Reasonable P/E (≤ 25x). Bubble size reflects market cap.'}
          </p>
        </div>

        <div className="view-pills">
          <button
            type="button"
            className={`view-pill ${axisMode === 'pillars' ? 'active' : ''}`}
            onClick={() => setAxisMode('pillars')}
          >
            Quality vs Value Score
          </button>
          <button
            type="button"
            className={`view-pill ${axisMode === 'fundamentals' ? 'active' : ''}`}
            onClick={() => setAxisMode('fundamentals')}
          >
            ROIC % vs P/E Multiple
          </button>
        </div>
      </div>

      <div className="panel-body">
        <div
          style={{
            display: 'flex',
            gap: 16,
            flexWrap: 'wrap',
            fontSize: 12,
            color: 'var(--ink-secondary)',
            marginBottom: 12,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: '#0f6d50',
                display: 'inline-block',
              }}
            />
            In Model Portfolio
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: '#1b4d7e',
                display: 'inline-block',
              }}
            />
            QARP Score ≥ 70
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: '#94a3b8',
                display: 'inline-block',
              }}
            />
            Other Screened Equities (showing {points.length})
          </span>
        </div>

        {points.length === 0 ? (
          <div className="empty-state">
            No screened equities fall within the plotted range. Relax a filter rule to visualize candidates.
          </div>
        ) : (
          <div style={{ width: '100%', height: 485 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 18, right: 24, bottom: 42, left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e0d5" />
                {axisMode === 'pillars' ? (
                  <ReferenceArea
                    x1={30}
                    x2={50}
                    y1={32}
                    y2={50}
                    fill="#0f6d50"
                    fillOpacity={0.08}
                    stroke="#0f6d50"
                    strokeOpacity={0.35}
                    strokeDasharray="4 4"
                  />
                ) : (
                  <ReferenceArea
                    x1={4}
                    x2={25}
                    y1={15}
                    y2={80}
                    fill="#0f6d50"
                    fillOpacity={0.08}
                    stroke="#0f6d50"
                    strokeOpacity={0.35}
                    strokeDasharray="4 4"
                  />
                )}
                <XAxis
                  type="number"
                  dataKey="x"
                  domain={axisMode === 'pillars' ? [0, 50] : [0, 60]}
                  name={axisMode === 'pillars' ? 'Value Score' : 'P/E Ratio'}
                  tick={{ fontSize: 11.5, fill: '#4a5562' }}
                  label={{
                    value: axisMode === 'pillars' ? 'Valuation Pillar Score (0–50) →' : 'Trailing P/E Ratio (x) →',
                    position: 'bottom',
                    offset: 14,
                    style: { fontSize: 12, fill: '#4a5562', fontWeight: 600 },
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  domain={axisMode === 'pillars' ? [0, 50] : [-5, 80]}
                  name={axisMode === 'pillars' ? 'Quality Score' : 'ROIC %'}
                  tick={{ fontSize: 11.5, fill: '#4a5562' }}
                  label={{
                    value: axisMode === 'pillars' ? 'Quality Pillar Score (0–50)' : 'ROIC (%)',
                    angle: -90,
                    position: 'insideLeft',
                    style: { fontSize: 12, fill: '#4a5562', fontWeight: 600, textAnchor: 'middle' },
                  }}
                />
                <ZAxis type="number" dataKey="z" range={[45, 320]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload as PlotPoint;
                    const s = p.stock;
                    return (
                      <div
                        style={{
                          background: '#ffffff',
                          border: '1px solid #cfc9bc',
                          borderRadius: 10,
                          padding: '10px 12px',
                          boxShadow: '0 8px 24px rgba(20,25,31,0.12)',
                          fontSize: 12,
                          minWidth: 200,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                          <strong className="mono">{s.symbol}</strong>
                          <span className="mono" style={{ color: '#0f6d50', fontWeight: 700 }}>
                            QARP {s.qarp_score}
                          </span>
                        </div>
                        <div style={{ color: '#727c88', marginBottom: 6 }}>{s.name}</div>
                        <div className="mono" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                          <span>ROIC: {s.roic !== null ? `${s.roic.toFixed(1)}%` : '—'}</span>
                          <span>P/E: {s.pe_ratio !== null ? `${s.pe_ratio.toFixed(1)}x` : '—'}</span>
                          <span>FCF Yld: {s.fcf_yield !== null ? `${s.fcf_yield.toFixed(1)}%` : '—'}</span>
                          <span>Cap: {formatMarketCap(s.market_cap)}</span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Scatter
                  data={points}
                  onClick={(node) => {
                    const candidate = node as unknown as { payload?: PlotPoint; stock?: Stock };
                    const clickedStock = candidate?.payload?.stock ?? candidate?.stock;
                    if (clickedStock) {
                      onSelectStock(clickedStock);
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  {points.map((entry) => {
                    const fill = entry.inPortfolio
                      ? '#0f6d50'
                      : entry.stock.qarp_score >= 70
                        ? '#1b4d7e'
                        : '#8c96a4';
                    return (
                      <Cell
                        key={entry.symbol}
                        fill={fill}
                        fillOpacity={entry.inPortfolio ? 0.92 : 0.72}
                        stroke={entry.inPortfolio ? '#0a4a36' : '#ffffff'}
                        strokeWidth={entry.inPortfolio ? 2 : 1}
                      />
                    );
                  })}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
