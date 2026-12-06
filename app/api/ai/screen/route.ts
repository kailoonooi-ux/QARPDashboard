import { NextResponse } from 'next/server';
import { callGroqJson, GroqConfigError } from '@/lib/groq';
import { METRICS, VALID_METRIC_KEYS } from '@/lib/metrics';
import type { AIScreenResult, FilterOperator, FilterRule, MetricKey } from '@/lib/types';

export const dynamic = 'force-dynamic';

const VALID_OPS = new Set<FilterOperator>(['gte', 'lte', 'gt', 'lt', 'between']);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const availableSectors: string[] = Array.isArray(body.sectors) ? body.sectors : [];

    if (!prompt) {
      return NextResponse.json({ error: 'Please describe the stock screen you want to build.' }, { status: 400 });
    }

    const metricCatalog = METRICS.map(
      (m) => `- ${m.key} (${m.label}, unit: ${m.format}): ${m.description}`
    ).join('\n');

    const systemPrompt = `You are a senior quantitative QARP (Quality at a Reasonable Price) equity analyst.
Translate the user's natural language request into a structured stock screening filter JSON object.

Available metric keys (ONLY use keys from this list):
${metricCatalog}

Available sectors (ONLY use exact strings from this list if sector filtering is requested, else return []):
${availableSectors.join(', ')}

Rules:
- Percentages (roic, roe, roa, gross_margin, operating_margin, net_margin, fcf_margin, fcf_yield, revenue_growth, eps_growth, dividend_yield, perf_1y, perf_ytd) are stored as plain numbers (e.g., 15 means 15%).
- market_cap is stored in raw USD (e.g., 10000000000 for $10B).
- debt_to_equity is a decimal ratio (e.g., 0.8 means 0.8x).
- operators allowed: "gte", "lte", "gt", "lt", "between" (when "between", include numeric "value" and "valueMax").
- Always return sensible, non-contradictory criteria that reflect QARP discipline.

Return strictly valid JSON with shape:
{
  "name": "Short screen title (max 40 chars)",
  "description": "One-sentence investment thesis for this screen",
  "rules": [{ "metric": "roic", "operator": "gte", "value": 15 }],
  "sectors": [],
  "sort_by": "qarp_score",
  "sort_dir": "desc",
  "rationale": "2-sentence explanation of why these thresholds fit the user's request"
}`;

    const raw = await callGroqJson<Partial<AIScreenResult>>(systemPrompt, prompt);

    const rules: FilterRule[] = [];
    if (Array.isArray(raw.rules)) {
      raw.rules.forEach((r, idx) => {
        if (!r || typeof r !== 'object') return;
        if (!VALID_METRIC_KEYS.has(r.metric as string)) return;
        if (!VALID_OPS.has(r.operator as FilterOperator)) return;
        const val = Number(r.value);
        if (!Number.isFinite(val)) return;
        const clean: FilterRule = {
          id: `ai_${Date.now()}_${idx}`,
          metric: r.metric as MetricKey,
          operator: r.operator as FilterOperator,
          value: val,
        };
        if (clean.operator === 'between') {
          const maxV = Number(r.valueMax);
          clean.valueMax = Number.isFinite(maxV) ? maxV : val;
        }
        rules.push(clean);
      });
    }

    const sectorSet = new Set(availableSectors);
    const sectors = Array.isArray(raw.sectors)
      ? raw.sectors.filter((s): s is string => typeof s === 'string' && sectorSet.has(s))
      : [];

    const result: AIScreenResult = {
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : 'AI QARP Screen',
      description: typeof raw.description === 'string' ? raw.description.trim() : prompt,
      rules,
      sectors,
      sort_by:
        typeof raw.sort_by === 'string' && VALID_METRIC_KEYS.has(raw.sort_by)
          ? (raw.sort_by as MetricKey)
          : 'qarp_score',
      sort_dir: raw.sort_dir === 'asc' ? 'asc' : 'desc',
      rationale: typeof raw.rationale === 'string' ? raw.rationale.trim() : 'Generated from your screening criteria.',
    };

    return NextResponse.json({ screen: result });
  } catch (err) {
    if (err instanceof GroqConfigError) {
      return NextResponse.json({ error: err.message, code: 'GROQ_NOT_CONFIGURED' }, { status: 503 });
    }
    const message = err instanceof Error ? err.message : 'Failed to build AI screen';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
