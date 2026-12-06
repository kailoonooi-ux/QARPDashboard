import { NextResponse } from 'next/server';
import { VALID_METRIC_KEYS } from '@/lib/metrics';
import { getSupabaseServerClient } from '@/lib/supabase';
import type { FilterRule } from '@/lib/types';

export const dynamic = 'force-dynamic';

function sanitizeRules(input: unknown): FilterRule[] {
  if (!Array.isArray(input)) return [];
  const validOps = new Set(['gte', 'lte', 'gt', 'lt', 'between']);
  const out: FilterRule[] = [];

  for (let i = 0; i < input.length; i++) {
    const r = input[i] as Partial<FilterRule>;
    if (!r || typeof r !== 'object') continue;
    if (!r.metric || !VALID_METRIC_KEYS.has(r.metric)) continue;
    if (!r.operator || !validOps.has(r.operator)) continue;
    const val = Number(r.value);
    if (!Number.isFinite(val)) continue;

    const rule: FilterRule = {
      id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `rule_${Date.now()}_${i}`,
      metric: r.metric,
      operator: r.operator,
      value: val,
    };

    if (r.operator === 'between') {
      const valMax = Number(r.valueMax);
      rule.valueMax = Number.isFinite(valMax) ? valMax : val;
    }

    out.push(rule);
  }
  return out;
}

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from('filter_presets')
      .select('*')
      .order('is_default', { ascending: false })
      .order('category', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ filters: data ?? [] });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load filters';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      return NextResponse.json({ error: 'Filter name is required.' }, { status: 400 });
    }

    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const category = body.category === 'ai' ? 'ai' : 'custom';
    const rules = sanitizeRules(body.rules);
    const sectors = Array.isArray(body.sectors)
      ? body.sectors.filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
      : [];
    const sort_by =
      typeof body.sort_by === 'string' && VALID_METRIC_KEYS.has(body.sort_by)
        ? body.sort_by
        : 'qarp_score';
    const sort_dir = body.sort_dir === 'asc' ? 'asc' : 'desc';

    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from('filter_presets')
      .insert({
        name,
        description,
        category,
        is_default: false,
        rules,
        sectors,
        sort_by,
        sort_dir,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ filter: data }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create filter';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
