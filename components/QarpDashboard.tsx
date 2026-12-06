'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  Check,
  Download,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ScatterChart as ScatterIcon,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatMarketCap,
  formatMetricValue,
  METRIC_MAP,
  METRICS,
  OPERATOR_LABELS,
  type MetricCategory,
} from '@/lib/metrics';
import { computeMedian, filterStocks } from '@/lib/qarp-scoring';
import type {
  AIScreenResult,
  FilterOperator,
  FilterPreset,
  FilterRule,
  MetricKey,
  Portfolio,
  Stock,
  SyncLog,
} from '@/lib/types';
import { FilterModal } from './FilterModal';
import { PortfolioBuilder } from './PortfolioBuilder';
import { ScatterMap } from './ScatterMap';
import { StockDrawer } from './StockDrawer';

type MainTab = 'screener' | 'map' | 'portfolio';
type ColumnView = 'overview' | 'quality' | 'valuation' | 'growth';

const COLUMN_SETS: Record<ColumnView, MetricKey[]> = {
  overview: ['price', 'market_cap', 'pe_ratio', 'roic', 'fcf_yield', 'debt_to_equity'],
  quality: ['roic', 'roe', 'gross_margin', 'operating_margin', 'fcf_margin', 'debt_to_equity'],
  valuation: ['price', 'pe_ratio', 'peg_ratio', 'ev_ebitda', 'fcf_yield', 'p_fcf'],
  growth: ['revenue_growth', 'eps_growth', 'dividend_yield', 'beta', 'perf_1y', 'current_ratio'],
};

const METRIC_CATEGORIES: MetricCategory[] = [
  'Composite',
  'Quality',
  'Valuation',
  'Growth',
  'Health',
  'Market',
];

function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return 'Not synced yet';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function QarpDashboard() {
  const [activeTab, setActiveTab] = useState<MainTab>('screener');
  const [columnView, setColumnView] = useState<ColumnView>('overview');

  // Core data from Supabase
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [sectors, setSectors] = useState<string[]>([]);
  const [lastSync, setLastSync] = useState<SyncLog | null>(null);
  const [filters, setFilters] = useState<FilterPreset[]>([]);
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [activePortfolioId, setActivePortfolioId] = useState<string | null>(null);

  // Groq status
  const [groqConfigured, setGroqConfigured] = useState<boolean>(false);
  const [groqModel, setGroqModel] = useState<string>('llama-3.3-70b-versatile');

  // Active filter workbench state
  const [activeFilterId, setActiveFilterId] = useState<string | null>(null);
  const [activeRules, setActiveRules] = useState<FilterRule[]>([]);
  const [activeSectors, setActiveSectors] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<MetricKey>('qarp_score');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 30;

  // AI Screen Builder state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiLastScreen, setAiLastScreen] = useState<AIScreenResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // UI state
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingFilter, setSavingFilter] = useState(false);
  const [filterModal, setFilterModal] = useState<{
    open: boolean;
    mode: 'create' | 'rename';
    initialName: string;
    initialDescription: string;
  }>({ open: false, mode: 'create', initialName: '', initialDescription: '' });
  const [selectedStock, setSelectedStock] = useState<Stock | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'error' } | null>(null);

  const showToast = useCallback((message: string, type: 'info' | 'error' = 'info') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  // Initial parallel bootstrap
  useEffect(() => {
    let cancelled = false;

    async function loadAll() {
      setInitialLoading(true);
      try {
        const [stocksRes, filtersRes, portfoliosRes, aiRes] = await Promise.all([
          fetch('/api/stocks'),
          fetch('/api/filters'),
          fetch('/api/portfolios'),
          fetch('/api/ai/status'),
        ]);

        const [stocksJson, filtersJson, portfoliosJson, aiJson] = await Promise.all([
          stocksRes.json(),
          filtersRes.json(),
          portfoliosRes.json(),
          aiRes.json(),
        ]);

        if (cancelled) return;

        if (stocksRes.ok) {
          setStocks(stocksJson.stocks ?? []);
          setSectors(stocksJson.sectors ?? []);
          setLastSync(stocksJson.lastSync ?? null);
        } else {
          showToast(stocksJson.error || 'Failed to load stocks', 'error');
        }

        if (filtersRes.ok) {
          const loadedFilters: FilterPreset[] = filtersJson.filters ?? [];
          setFilters(loadedFilters);
          const def = loadedFilters.find((f) => f.is_default) ?? loadedFilters[0] ?? null;
          if (def) {
            setActiveFilterId(def.id);
            setActiveRules(def.rules ?? []);
            setActiveSectors(def.sectors ?? []);
            setSortBy(def.sort_by || 'qarp_score');
            setSortDir(def.sort_dir || 'desc');
          }
        }

        if (portfoliosRes.ok) {
          const loadedPortfolios: Portfolio[] = portfoliosJson.portfolios ?? [];
          setPortfolios(loadedPortfolios);
          if (loadedPortfolios[0]) {
            setActivePortfolioId(loadedPortfolios[0].id);
          }
        }

        if (aiRes.ok) {
          setGroqConfigured(Boolean(aiJson.configured));
          if (aiJson.model) setGroqModel(aiJson.model);
        }
      } catch {
        if (!cancelled) {
          showToast('Unable to reach backend APIs. Please try refreshing.', 'error');
        }
      } finally {
        if (!cancelled) setInitialLoading(false);
      }
    }

    loadAll();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  // Live refresh market data from TradingView -> Supabase
  const handleRefreshMarketData = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/stocks/refresh', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Refresh failed', 'error');
      } else {
        setStocks(data.stocks ?? []);
        setSectors(data.sectors ?? []);
        setLastSync(data.lastSync ?? null);
        showToast(
          `Refreshed ${(data.stocks ?? []).length} US equities in ${((data.lastSync?.duration_ms ?? 0) / 1000).toFixed(1)}s.`
        );
      }
    } catch {
      showToast('Network error during market data refresh.', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  // Active filter object & dirty detection
  const activeFilter = useMemo(
    () => filters.find((f) => f.id === activeFilterId) ?? null,
    [filters, activeFilterId]
  );

  const filterModified = useMemo(() => {
    if (!activeFilter) return activeRules.length > 0 || activeSectors.length > 0;
    return (
      JSON.stringify(activeRules) !== JSON.stringify(activeFilter.rules ?? []) ||
      JSON.stringify([...activeSectors].sort()) !== JSON.stringify([...(activeFilter.sectors ?? [])].sort()) ||
      sortBy !== activeFilter.sort_by ||
      sortDir !== activeFilter.sort_dir
    );
  }, [activeFilter, activeRules, activeSectors, sortBy, sortDir]);

  // Compute match count for every saved preset
  const presetMatchCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of filters) {
      counts.set(f.id, filterStocks(stocks, f.rules ?? [], f.sectors ?? [], '').length);
    }
    return counts;
  }, [filters, stocks]);

  // Apply active rules, sectors, search, and sort
  const screenedStocks = useMemo(() => {
    const matched = filterStocks(stocks, activeRules, activeSectors, search);
    return [...matched].sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      return sortDir === 'desc' ? bv - av : av - bv;
    });
  }, [stocks, activeRules, activeSectors, search, sortBy, sortDir]);

  // Reset to page 1 when filtered set shrinks
  const totalPages = Math.max(1, Math.ceil(screenedStocks.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedStocks = useMemo(
    () => screenedStocks.slice((safePage - 1) * pageSize, safePage * pageSize),
    [screenedStocks, safePage]
  );

  // Screener summary KPIs
  const summaryStats = useMemo(() => {
    return {
      count: screenedStocks.length,
      medianQarp: computeMedian(screenedStocks.map((s) => s.qarp_score)),
      medianRoic: computeMedian(screenedStocks.map((s) => s.roic)),
      medianPe: computeMedian(
        screenedStocks.map((s) => (s.pe_ratio && s.pe_ratio > 0 ? s.pe_ratio : null))
      ),
      medianFcfYield: computeMedian(screenedStocks.map((s) => s.fcf_yield)),
    };
  }, [screenedStocks]);

  // Active portfolio holdings lookup
  const activePortfolio = useMemo(
    () => portfolios.find((p) => p.id === activePortfolioId) ?? portfolios[0] ?? null,
    [portfolios, activePortfolioId]
  );

  const portfolioSymbols = useMemo(
    () => new Set((activePortfolio?.holdings ?? []).map((h) => h.symbol)),
    [activePortfolio]
  );

  // Filter manipulation handlers
  const selectPreset = (preset: FilterPreset) => {
    setActiveFilterId(preset.id);
    setActiveRules(preset.rules ?? []);
    setActiveSectors(preset.sectors ?? []);
    setSortBy(preset.sort_by || 'qarp_score');
    setSortDir(preset.sort_dir || 'desc');
    setAiLastScreen(null);
    setPage(1);
  };

  const clearAllFilters = () => {
    setActiveFilterId(null);
    setActiveRules([]);
    setActiveSectors([]);
    setSearch('');
    setAiLastScreen(null);
    setPage(1);
  };

  const addRule = () => {
    const used = new Set(activeRules.map((r) => r.metric));
    const nextMetric = METRICS.find((m) => !used.has(m.key)) ?? METRICS[0];
    setActiveRules((prev) => [
      ...prev,
      {
        id: `r_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        metric: nextMetric.key,
        operator: nextMetric.defaultOperator,
        value: nextMetric.defaultValue,
        valueMax: nextMetric.defaultValueMax,
      },
    ]);
    setPage(1);
  };

  const updateRule = (id: string, patch: Partial<FilterRule>) => {
    setActiveRules((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, ...patch };
        if (patch.metric && patch.metric !== r.metric) {
          const def = METRIC_MAP[patch.metric];
          next.operator = def.defaultOperator;
          next.value = def.defaultValue;
          next.valueMax = def.defaultValueMax;
        }
        if (next.operator === 'between' && next.valueMax === undefined) {
          next.valueMax = next.value + (METRIC_MAP[next.metric]?.step ?? 5) * 5;
        }
        return next;
      })
    );
    setPage(1);
  };

  const removeRule = (id: string) => {
    setActiveRules((prev) => prev.filter((r) => r.id !== id));
    setPage(1);
  };

  const toggleSector = (sector: string) => {
    setActiveSectors((prev) =>
      prev.includes(sector) ? prev.filter((s) => s !== sector) : [...prev, sector]
    );
    setPage(1);
  };

  const handleSort = (metric: MetricKey) => {
    if (sortBy === metric) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(metric);
      const def = METRIC_MAP[metric];
      setSortDir(def?.higherIsBetter === false ? 'asc' : 'desc');
    }
    setPage(1);
  };

  // Persist modified active filter to Supabase
  const handleUpdateActiveFilter = async () => {
    if (!activeFilter) return;
    setSavingFilter(true);
    try {
      const res = await fetch(`/api/filters/${activeFilter.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rules: activeRules,
          sectors: activeSectors,
          sort_by: sortBy,
          sort_dir: sortDir,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to save filter changes', 'error');
      } else {
        setFilters((prev) => prev.map((f) => (f.id === activeFilter.id ? data.filter : f)));
        showToast(`Saved updates to "${activeFilter.name}".`);
      }
    } catch {
      showToast('Failed to update filter.', 'error');
    } finally {
      setSavingFilter(false);
    }
  };

  // Create new filter or rename existing via FilterModal
  const handleModalSubmit = async (name: string, description: string) => {
    setSavingFilter(true);
    try {
      if (filterModal.mode === 'create') {
        const res = await fetch('/api/filters', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            description,
            category: aiLastScreen ? 'ai' : 'custom',
            rules: activeRules,
            sectors: activeSectors,
            sort_by: sortBy,
            sort_dir: sortDir,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || 'Failed to create filter', 'error');
        } else {
          const created = data.filter as FilterPreset;
          setFilters((prev) => [...prev, created]);
          setActiveFilterId(created.id);
          setFilterModal((m) => ({ ...m, open: false }));
          showToast(`Created custom filter "${created.name}".`);
        }
      } else if (activeFilter) {
        const res = await fetch(`/api/filters/${activeFilter.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, description }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || 'Failed to rename filter', 'error');
        } else {
          setFilters((prev) => prev.map((f) => (f.id === activeFilter.id ? data.filter : f)));
          setFilterModal((m) => ({ ...m, open: false }));
          showToast(`Updated "${name}".`);
        }
      }
    } finally {
      setSavingFilter(false);
    }
  };

  const handleDeleteFilter = async (preset: FilterPreset) => {
    try {
      const res = await fetch(`/api/filters/${preset.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const d = await res.json();
        showToast(d.error || 'Failed to delete filter', 'error');
        return;
      }
      const next = filters.filter((f) => f.id !== preset.id);
      setFilters(next);
      if (activeFilterId === preset.id) {
        const fallback = next[0] ?? null;
        if (fallback) selectPreset(fallback);
        else clearAllFilters();
      }
      showToast(`Deleted filter "${preset.name}".`);
    } catch {
      showToast('Network error deleting filter.', 'error');
    }
  };

  // Groq Natural-Language Screen Builder
  const handleRunAiScreen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/screen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt, sectors }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'Failed to generate AI screen.');
      } else {
        const screen = data.screen as AIScreenResult;
        setAiLastScreen(screen);
        setActiveFilterId(null);
        setActiveRules(screen.rules);
        setActiveSectors(screen.sectors);
        setSortBy(screen.sort_by);
        setSortDir(screen.sort_dir);
        setPage(1);
        showToast(`Applied AI screen "${screen.name}". Click Save as New to keep it.`);
      }
    } catch {
      setAiError('Network error reaching Groq AI endpoint.');
    } finally {
      setAiLoading(false);
    }
  };

  // Portfolio mutations with instant optimistic UI + Supabase persistence
  const handleToggleStockInPortfolio = async (stock: Stock) => {
    if (!activePortfolio) return;
    const prevPortfolios = portfolios;
    const exists = activePortfolio.holdings.some((h) => h.symbol === stock.symbol);
    let nextHoldings: Array<{ symbol: string; weight: number; notes: string }>;

    if (exists) {
      nextHoldings = activePortfolio.holdings
        .filter((h) => h.symbol !== stock.symbol)
        .map((h) => ({ symbol: h.symbol, weight: h.weight, notes: h.notes }));
    } else {
      const currentTotal = activePortfolio.holdings.reduce((s, h) => s + h.weight, 0);
      const suggestedWeight =
        activePortfolio.holdings.length === 0
          ? 100
          : currentTotal < 100
            ? Math.min(10, Number((100 - currentTotal).toFixed(1)))
            : Number((100 / (activePortfolio.holdings.length + 1)).toFixed(1));

      nextHoldings = [
        ...activePortfolio.holdings.map((h) => ({
          symbol: h.symbol,
          weight: h.weight,
          notes: h.notes,
        })),
        { symbol: stock.symbol, weight: suggestedWeight, notes: '' },
      ];
    }

    // Optimistically update local state immediately
    const optimisticPortfolio: Portfolio = {
      ...activePortfolio,
      updated_at: new Date().toISOString(),
      holdings: nextHoldings.map((h) => {
        const existing = activePortfolio.holdings.find((eh) => eh.symbol === h.symbol);
        return (
          existing ?? {
            id: `opt_${h.symbol}`,
            portfolio_id: activePortfolio.id,
            symbol: h.symbol,
            weight: h.weight,
            notes: h.notes,
            added_at: new Date().toISOString(),
            stock,
          }
        );
      }),
    };
    setPortfolios((prev) => prev.map((p) => (p.id === activePortfolio.id ? optimisticPortfolio : p)));

    const ok = await handleSavePortfolio(
      activePortfolio.id,
      {
        name: activePortfolio.name,
        description: activePortfolio.description,
        capital: activePortfolio.capital,
        holdings: nextHoldings,
      },
      true
    );

    if (!ok) {
      setPortfolios(prevPortfolios);
      return;
    }

    showToast(
      exists
        ? `Removed ${stock.symbol} from ${activePortfolio.name}.`
        : `Added ${stock.symbol} to ${activePortfolio.name}.`
    );
  };

  const handleCreatePortfolio = async (name: string, capital: number) => {
    try {
      const res = await fetch('/api/portfolios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, capital, description: 'Custom QARP model portfolio' }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to create portfolio', 'error');
        return;
      }
      const created = data.portfolio as Portfolio;
      setPortfolios((prev) => [...prev, created]);
      setActivePortfolioId(created.id);
      showToast(`Created portfolio "${created.name}".`);
    } catch {
      showToast('Network error creating portfolio.', 'error');
    }
  };

  const handleSavePortfolio = async (
    id: string,
    payload: {
      name: string;
      description: string;
      capital: number;
      holdings: Array<{ symbol: string; weight: number; notes: string }>;
    },
    silentSuccess = false
  ): Promise<boolean> => {
    try {
      const res = await fetch(`/api/portfolios/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to save portfolio', 'error');
        return false;
      }
      setPortfolios((prev) => prev.map((p) => (p.id === id ? data.portfolio : p)));
      if (!silentSuccess) {
        showToast(`Saved "${data.portfolio.name}".`);
      }
      return true;
    } catch {
      showToast('Network error saving portfolio.', 'error');
      return false;
    }
  };

  const handleDeletePortfolio = async (id: string) => {
    try {
      const res = await fetch(`/api/portfolios/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        showToast('Failed to delete portfolio.', 'error');
        return;
      }
      const next = portfolios.filter((p) => p.id !== id);
      setPortfolios(next);
      setActivePortfolioId(next[0]?.id ?? null);
      showToast('Deleted model portfolio.');
    } catch {
      showToast('Network error deleting portfolio.', 'error');
    }
  };

  // Export screened stocks CSV
  const handleExportScreenerCsv = () => {
    const header = [
      'Symbol',
      'Name',
      'Sector',
      'QARP Score',
      'Quality Score',
      'Value Score',
      'Price',
      'Market Cap',
      'P/E',
      'EV/EBITDA',
      'PEG',
      'FCF Yield (%)',
      'ROIC (%)',
      'ROE (%)',
      'Operating Margin (%)',
      'Debt/Equity',
      'Rev Growth (%)',
    ];
    const rows = screenedStocks.map((s) =>
      [
        s.symbol,
        `"${s.name.replace(/"/g, '""')}"`,
        `"${s.sector ?? ''}"`,
        s.qarp_score,
        s.quality_score,
        s.value_score,
        s.price ?? '',
        s.market_cap ?? '',
        s.pe_ratio ?? '',
        s.ev_ebitda ?? '',
        s.peg_ratio ?? '',
        s.fcf_yield ?? '',
        s.roic ?? '',
        s.roe ?? '',
        s.operating_margin ?? '',
        s.debt_to_equity ?? '',
        s.revenue_growth ?? '',
      ].join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qarp-screen-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const visibleColumns = COLUMN_SETS[columnView];

  return (
    <div className="app-shell">
      {/* Top Masthead */}
      <header className="masthead">
        <div className="masthead-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              Q
            </span>
            <div>
              <h1 className="brand-title">QARP Terminal</h1>
              <div className="brand-subtitle">Quality at a Reasonable Price</div>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Primary Workspace">
            <button
              id="tab-screener"
              type="button"
              className={`nav-tab ${activeTab === 'screener' ? 'active' : ''}`}
              onClick={() => setActiveTab('screener')}
            >
              <Filter size={15} /> Screener
            </button>
            <button
              id="tab-map"
              type="button"
              className={`nav-tab ${activeTab === 'map' ? 'active' : ''}`}
              onClick={() => setActiveTab('map')}
            >
              <ScatterIcon size={15} /> Quality × Value Map
            </button>
            <button
              id="tab-portfolio"
              type="button"
              className={`nav-tab ${activeTab === 'portfolio' ? 'active' : ''}`}
              onClick={() => setActiveTab('portfolio')}
            >
              <Briefcase size={15} /> Model Portfolio
              <span className="nav-badge">{activePortfolio?.holdings.length ?? 0}</span>
            </button>
          </nav>

          <div className="masthead-actions">
            <span
              className={`status-chip ${groqConfigured ? 'ready' : 'warn'}`}
              title={
                groqConfigured
                  ? `Groq LLM active (${groqModel})`
                  : 'Set GROQ_API_KEY in Vercel Environment Variables to enable AI features'
              }
            >
              <Sparkles size={12} />
              {groqConfigured ? 'Groq AI Ready' : 'Groq Key Unset'}
            </span>

            <div className="sync-meta">
              <span className="sync-meta-primary mono">{stocks.length} US Equities</span>
              <span className="sync-meta-sub">
                Synced {formatRelativeTime(lastSync?.created_at)}
              </span>
            </div>

            <button
              id="refresh-data-btn"
              type="button"
              className="btn btn-primary"
              onClick={handleRefreshMarketData}
              disabled={refreshing}
            >
              <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
              {refreshing ? 'Refreshing...' : 'Refresh Data'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="main-container">
        {initialLoading ? (
          <div className="panel" style={{ padding: '64px 24px', textAlign: 'center' }}>
            <Loader2 size={28} className="spin" style={{ color: 'var(--navy)', marginBottom: 12 }} />
            <div style={{ fontWeight: 600, fontSize: 15 }}>
              Loading US equity universe & saved QARP screens...
            </div>
            <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
              First boot automatically pulls live fundamentals from TradingView into Supabase.
            </div>
          </div>
        ) : activeTab === 'portfolio' ? (
          <PortfolioBuilder
            portfolios={portfolios}
            activePortfolioId={activePortfolioId}
            allStocks={stocks}
            screenedStocks={screenedStocks}
            groqConfigured={groqConfigured}
            onSelectPortfolio={setActivePortfolioId}
            onCreatePortfolio={handleCreatePortfolio}
            onSavePortfolio={handleSavePortfolio}
            onDeletePortfolio={handleDeletePortfolio}
            onSelectStock={setSelectedStock}
          />
        ) : activeTab === 'map' ? (
          <ScatterMap
            stocks={screenedStocks}
            portfolioSymbols={portfolioSymbols}
            onSelectStock={setSelectedStock}
          />
        ) : (
          <div className="screener-grid">
            {/* Left Filter Workbench Rail */}
            <aside className="sidebar-stack">
              {/* Saved Filters & Presets */}
              <section className="panel">
                <div className="panel-header">
                  <h2 className="panel-title">
                    <SlidersHorizontal size={15} /> QARP Screens
                  </h2>
                  <button
                    id="new-filter-open-btn"
                    type="button"
                    className="btn btn-xs"
                    onClick={() =>
                      setFilterModal({
                        open: true,
                        mode: 'create',
                        initialName: aiLastScreen?.name ?? '',
                        initialDescription: aiLastScreen?.description ?? '',
                      })
                    }
                  >
                    <Plus size={12} /> Save New
                  </button>
                </div>
                <div className="panel-body">
                  <div className="preset-list">
                    <button
                      type="button"
                      className={`preset-item ${activeFilterId === null && activeRules.length === 0 ? 'active' : ''}`}
                      onClick={clearAllFilters}
                    >
                      <div className="preset-item-top">
                        <span className="preset-name">Full US Universe ($2B+)</span>
                        <span className="preset-count">{stocks.length}</span>
                      </div>
                      <span className="preset-desc">
                        Unfiltered NYSE & NASDAQ common equities ranked by QARP composite score.
                      </span>
                    </button>

                    {filters.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className={`preset-item ${activeFilterId === preset.id ? 'active' : ''}`}
                        onClick={() => selectPreset(preset)}
                      >
                        <div className="preset-item-top">
                          <span className="preset-name">{preset.name}</span>
                          <span className="preset-count">
                            {presetMatchCounts.get(preset.id) ?? 0}
                          </span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <span className={`preset-tag ${preset.category}`}>
                            {preset.category === 'preset'
                              ? 'Preset'
                              : preset.category === 'ai'
                                ? 'AI Screen'
                                : 'Custom'}
                          </span>
                          <span className="muted" style={{ fontSize: 11 }}>
                            {(preset.rules ?? []).length} rules
                          </span>
                        </div>
                        {preset.description && (
                          <span className="preset-desc">{preset.description}</span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Groq AI Natural-Language Screen Builder */}
              <section className="panel">
                <div className="panel-header">
                  <h2 className="panel-title">
                    <Sparkles size={15} /> AI Screen Builder
                  </h2>
                  <span className="muted" style={{ fontSize: 11 }}>
                    Groq LLM
                  </span>
                </div>
                <div className="panel-body">
                  <form className="ai-box" onSubmit={handleRunAiScreen}>
                    <textarea
                      id="ai-screen-prompt"
                      className="ai-textarea"
                      placeholder='Describe a screen, e.g. "Cash-rich healthcare or tech compounders with ROIC > 18%, low debt, and P/E under 26"'
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                    />
                    <button
                      id="ai-screen-submit"
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={aiLoading || !aiPrompt.trim()}
                    >
                      {aiLoading ? (
                        <>
                          <Loader2 size={14} className="spin" /> Translating Criteria...
                        </>
                      ) : (
                        <>
                          <Sparkles size={14} /> Generate QARP Screen
                        </>
                      )}
                    </button>
                    {!groqConfigured && !aiError && (
                      <div className="setup-hint">
                        Add <code>GROQ_API_KEY</code> in Vercel Environment Variables to activate
                        natural-language screening.
                      </div>
                    )}
                    {aiError && <div className="setup-hint">{aiError}</div>}
                    {aiLastScreen && (
                      <div className="ai-rationale">
                        <strong>{aiLastScreen.name}:</strong> {aiLastScreen.rationale}
                      </div>
                    )}
                  </form>
                </div>
              </section>

              {/* Active Criteria Builder */}
              <section className="panel">
                <div className="panel-header">
                  <h2 className="panel-title">
                    Criteria Rules ({activeRules.length})
                  </h2>
                  <button
                    id="add-rule-btn"
                    type="button"
                    className="btn btn-xs"
                    onClick={addRule}
                  >
                    <Plus size={12} /> Add Rule
                  </button>
                </div>
                <div className="panel-body">
                  {activeRules.length === 0 ? (
                    <p className="ai-note" style={{ margin: '0 0 8px' }}>
                      No metric thresholds active. Click <strong>+ Add Rule</strong> to screen by
                      ROIC, P/E, FCF Yield, Debt/Equity, margins, or growth.
                    </p>
                  ) : (
                    <div className="rules-list">
                      {activeRules.map((rule) => {
                        const def = METRIC_MAP[rule.metric];
                        const isMktCap = rule.metric === 'market_cap';
                        const displayVal = isMktCap ? rule.value / 1e9 : rule.value;
                        const displayMax =
                          isMktCap && rule.valueMax !== undefined
                            ? rule.valueMax / 1e9
                            : rule.valueMax;

                        return (
                          <div key={rule.id} className="rule-card">
                            <div className="rule-row-top">
                              <select
                                className="select select-metric"
                                value={rule.metric}
                                onChange={(e) =>
                                  updateRule(rule.id, { metric: e.target.value as MetricKey })
                                }
                                aria-label="Filter metric"
                              >
                                {METRIC_CATEGORIES.map((cat) => (
                                  <optgroup key={cat} label={cat}>
                                    {METRICS.filter((m) => m.category === cat).map((m) => (
                                      <option key={m.key} value={m.key}>
                                        {m.label}
                                      </option>
                                    ))}
                                  </optgroup>
                                ))}
                              </select>
                              <button
                                type="button"
                                className="btn btn-ghost btn-icon"
                                onClick={() => removeRule(rule.id)}
                                aria-label="Remove criterion"
                              >
                                <X size={14} />
                              </button>
                            </div>

                            <div className="rule-row-bottom">
                              <select
                                className="select select-op"
                                value={rule.operator}
                                onChange={(e) =>
                                  updateRule(rule.id, {
                                    operator: e.target.value as FilterOperator,
                                  })
                                }
                                aria-label="Comparison operator"
                              >
                                {Object.entries(OPERATOR_LABELS).map(([op, label]) => (
                                  <option key={op} value={op}>
                                    {label}
                                  </option>
                                ))}
                              </select>

                              <input
                                type="number"
                                className="input input-num"
                                step={isMktCap ? 1 : def?.step ?? 0.5}
                                value={Number.isFinite(displayVal) ? displayVal : 0}
                                onChange={(e) => {
                                  const raw = Number(e.target.value);
                                  updateRule(rule.id, {
                                    value: isMktCap ? raw * 1e9 : raw,
                                  });
                                }}
                                aria-label="Threshold value"
                              />

                              {rule.operator === 'between' && (
                                <>
                                  <span className="muted" style={{ fontSize: 11 }}>
                                    to
                                  </span>
                                  <input
                                    type="number"
                                    className="input input-num"
                                    step={isMktCap ? 1 : def?.step ?? 0.5}
                                    value={Number.isFinite(displayMax ?? 0) ? displayMax ?? 0 : 0}
                                    onChange={(e) => {
                                      const raw = Number(e.target.value);
                                      updateRule(rule.id, {
                                        valueMax: isMktCap ? raw * 1e9 : raw,
                                      });
                                    }}
                                    aria-label="Maximum threshold value"
                                  />
                                </>
                              )}

                              {isMktCap && (
                                <span className="muted mono" style={{ fontSize: 11 }}>
                                  $B
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Sector Multi-Select */}
                  <div style={{ marginTop: 14 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          color: 'var(--ink-muted)',
                        }}
                      >
                        Sectors ({activeSectors.length === 0 ? 'All' : activeSectors.length})
                      </span>
                      {activeSectors.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => setActiveSectors([])}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="sector-chips">
                      {sectors.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          className={`sector-chip ${activeSectors.includes(sec) ? 'active' : ''}`}
                          onClick={() => toggleSector(sec)}
                        >
                          {sec}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Save / Update / Reset / Delete Filter Buttons */}
                  <div className="filter-actions-row">
                    {activeFilter && (
                      <button
                        id="save-filter-changes-btn"
                        type="button"
                        className="btn btn-emerald btn-xs"
                        onClick={handleUpdateActiveFilter}
                        disabled={savingFilter || !filterModified}
                      >
                        <Save size={12} /> Save Changes
                      </button>
                    )}

                    <button
                      id="save-as-new-filter-btn"
                      type="button"
                      className="btn btn-primary btn-xs"
                      onClick={() =>
                        setFilterModal({
                          open: true,
                          mode: 'create',
                          initialName: aiLastScreen?.name ?? (activeFilter ? `${activeFilter.name} (Copy)` : ''),
                          initialDescription: aiLastScreen?.description ?? activeFilter?.description ?? '',
                        })
                      }
                    >
                      <Plus size={12} /> Save as New
                    </button>

                    {activeFilter && filterModified && (
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => selectPreset(activeFilter)}
                        title="Revert unsaved edits"
                      >
                        <RotateCcw size={12} /> Revert
                      </button>
                    )}

                    {activeFilter && activeFilter.category !== 'preset' && (
                      <button
                        type="button"
                        className="btn btn-danger btn-xs"
                        onClick={() => handleDeleteFilter(activeFilter)}
                        title="Delete custom filter"
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    )}
                  </div>
                </div>
              </section>
            </aside>

            {/* Right Main Screener Results Area */}
            <section>
              {/* Dynamic KPI Summary Strip */}
              <div className="kpi-strip">
                <div className="kpi-card">
                  <div className="kpi-label">Qualifying Equities</div>
                  <div className="kpi-value">{summaryStats.count}</div>
                  <div className="kpi-sub">
                    of {stocks.length} screened US stocks
                  </div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">Median QARP Score</div>
                  <div className="kpi-value">
                    {summaryStats.medianQarp !== null ? Math.round(summaryStats.medianQarp) : '—'}
                  </div>
                  <div className="kpi-sub">Composite 0–100 scale</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">Median ROIC</div>
                  <div className="kpi-value pos">
                    {summaryStats.medianRoic !== null
                      ? `${summaryStats.medianRoic.toFixed(1)}%`
                      : '—'}
                  </div>
                  <div className="kpi-sub">Capital efficiency</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">Median P/E (TTM)</div>
                  <div className="kpi-value">
                    {summaryStats.medianPe !== null ? `${summaryStats.medianPe.toFixed(1)}x` : '—'}
                  </div>
                  <div className="kpi-sub">Earnings valuation</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">Median FCF Yield</div>
                  <div className="kpi-value">
                    {summaryStats.medianFcfYield !== null
                      ? `${summaryStats.medianFcfYield.toFixed(2)}%`
                      : '—'}
                  </div>
                  <div className="kpi-sub">Cash generation yield</div>
                </div>
              </div>

              {/* Screener Table Card */}
              <div className="panel">
                <div className="table-toolbar">
                  <div className="search-wrap">
                    <Search size={14} className="search-icon" />
                    <input
                      id="screener-search-input"
                      type="text"
                      className="search-input"
                      placeholder="Filter ticker, company, sector, industry..."
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPage(1);
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div className="view-pills" role="tablist" aria-label="Table column views">
                      {(['overview', 'quality', 'valuation', 'growth'] as ColumnView[]).map((v) => (
                        <button
                          key={v}
                          type="button"
                          className={`view-pill ${columnView === v ? 'active' : ''}`}
                          onClick={() => setColumnView(v)}
                        >
                          {v === 'overview'
                            ? 'Overview'
                            : v === 'quality'
                              ? 'Quality'
                              : v === 'valuation'
                                ? 'Valuation'
                                : 'Growth & Risk'}
                        </button>
                      ))}
                    </div>

                    <button
                      id="export-screener-csv"
                      type="button"
                      className="btn btn-sm"
                      onClick={handleExportScreenerCsv}
                      disabled={screenedStocks.length === 0}
                    >
                      <Download size={14} /> Export CSV
                    </button>
                  </div>
                </div>

                {screenedStocks.length === 0 ? (
                  <div className="empty-state">
                    <strong style={{ color: 'var(--ink-primary)', fontSize: 15 }}>
                      No equities match all active screening criteria
                    </strong>
                    <span>
                      Try loosening one of the threshold rules in the left panel or clearing sector
                      filters.
                    </span>
                    <button type="button" className="btn btn-sm" onClick={clearAllFilters}>
                      Reset to Full Universe
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="table-scroll">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th className="left">Equity</th>
                            <th
                              className={`sortable ${sortBy === 'qarp_score' ? 'sorted' : ''}`}
                              onClick={() => handleSort('qarp_score')}
                            >
                              QARP{' '}
                              {sortBy === 'qarp_score' &&
                                (sortDir === 'desc' ? (
                                  <ArrowDown size={11} style={{ verticalAlign: 'middle' }} />
                                ) : (
                                  <ArrowUp size={11} style={{ verticalAlign: 'middle' }} />
                                ))}
                            </th>
                            {visibleColumns.map((col) => (
                              <th
                                key={col}
                                className={`sortable ${sortBy === col ? 'sorted' : ''}`}
                                onClick={() => handleSort(col)}
                                title={METRIC_MAP[col]?.description}
                              >
                                {METRIC_MAP[col]?.shortLabel ?? col}{' '}
                                {sortBy === col &&
                                  (sortDir === 'desc' ? (
                                    <ArrowDown size={11} style={{ verticalAlign: 'middle' }} />
                                  ) : (
                                    <ArrowUp size={11} style={{ verticalAlign: 'middle' }} />
                                  ))}
                              </th>
                            ))}
                            <th>Portfolio</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedStocks.map((stock) => {
                            const inPort = portfolioSymbols.has(stock.symbol);
                            const scoreClass =
                              stock.qarp_score >= 70
                                ? 'high'
                                : stock.qarp_score >= 52
                                  ? 'mid'
                                  : 'low';

                            return (
                              <tr
                                key={stock.symbol}
                                className={inPort ? 'in-portfolio' : ''}
                                onClick={() => setSelectedStock(stock)}
                              >
                                <td className="left">
                                  <div className="ticker-cell">
                                    <div className="ticker-row">
                                      <span className="ticker-symbol">{stock.symbol}</span>
                                      {stock.exchange && (
                                        <span className="ticker-exchange">{stock.exchange}</span>
                                      )}
                                    </div>
                                    <span className="ticker-name" title={stock.name}>
                                      {stock.name}
                                    </span>
                                  </div>
                                </td>

                                <td>
                                  <div
                                    className="score-box"
                                    title={`Quality ${stock.quality_score}/50 · Valuation ${stock.value_score}/50`}
                                  >
                                    <span className={`score-pill ${scoreClass}`}>
                                      {stock.qarp_score}
                                    </span>
                                    <div className="score-bars">
                                      <div className="mini-bar-track">
                                        <div
                                          className="mini-bar-fill quality"
                                          style={{ width: `${(stock.quality_score / 50) * 100}%` }}
                                        />
                                      </div>
                                      <div className="mini-bar-track">
                                        <div
                                          className="mini-bar-fill value"
                                          style={{ width: `${(stock.value_score / 50) * 100}%` }}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                </td>

                                {visibleColumns.map((col) => {
                                  const v = stock[col];
                                  let colorClass = '';
                                  if (col === 'change_pct' || col === 'perf_1y' || col === 'perf_ytd') {
                                    if (typeof v === 'number') colorClass = v >= 0 ? 'pos' : 'neg';
                                  } else if (col === 'roic' && typeof v === 'number' && v >= 15) {
                                    colorClass = 'pos';
                                  } else if (col === 'fcf_yield' && typeof v === 'number' && v >= 4) {
                                    colorClass = 'pos';
                                  }
                                  return (
                                    <td key={col} className={`mono ${colorClass}`}>
                                      {col === 'market_cap'
                                        ? formatMarketCap(v)
                                        : formatMetricValue(col, v)}
                                    </td>
                                  );
                                })}

                                <td onClick={(e) => e.stopPropagation()}>
                                  <button
                                    type="button"
                                    className={`btn btn-xs ${inPort ? 'btn-emerald' : ''}`}
                                    onClick={() => handleToggleStockInPortfolio(stock)}
                                  >
                                    {inPort ? (
                                      <>
                                        <Check size={12} /> Added
                                      </>
                                    ) : (
                                      <>
                                        <Plus size={12} /> Add
                                      </>
                                    )}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="table-footer">
                      <span>
                        Showing {(safePage - 1) * pageSize + 1}–
                        {Math.min(safePage * pageSize, screenedStocks.length)} of{' '}
                        <strong>{screenedStocks.length}</strong> qualifying equities · Data via{' '}
                        {lastSync?.provider ?? 'TradingView US Equity Scanner'}
                      </span>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-xs"
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          disabled={safePage <= 1}
                        >
                          Prev
                        </button>
                        <span className="mono" style={{ padding: '0 6px' }}>
                          {safePage} / {totalPages}
                        </span>
                        <button
                          type="button"
                          className="btn btn-xs"
                          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                          disabled={safePage >= totalPages}
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Slide-over Stock Inspection Drawer */}
      <StockDrawer
        key={selectedStock?.symbol ?? 'closed'}
        stock={selectedStock}
        inPortfolio={selectedStock ? portfolioSymbols.has(selectedStock.symbol) : false}
        groqConfigured={groqConfigured}
        onClose={() => setSelectedStock(null)}
        onTogglePortfolio={handleToggleStockInPortfolio}
      />

      {/* Save / Create Filter Modal */}
      {filterModal.open && (
        <FilterModal
          mode={filterModal.mode}
          initialName={filterModal.initialName}
          initialDescription={filterModal.initialDescription}
          saving={savingFilter}
          onClose={() => setFilterModal((m) => ({ ...m, open: false }))}
          onSubmit={handleModalSubmit}
        />
      )}

      {/* Toast Notifications */}
      {toast && (
        <div className={`toast ${toast.type === 'error' ? 'error' : ''}`} role="status">
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
