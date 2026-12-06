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

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof body.name === 'string' && body.name.trim()) {
      patch.name = body.name.trim();
    }
    if (typeof body.description === 'string') {
      patch.description = body.description.trim();
    }
    if (Array.isArray(body.rules)) {
      patch.rules = sanitizeRules(body.rules);
    }
    if (Array.isArray(body.sectors)) {
      patch.sectors = body.sectors.filter(
        (s: unknown): s is string => typeof s === 'string' && s.trim().length > 0
      );
    }
    if (typeof body.sort_by === 'string' && VALID_METRIC_KEYS.has(body.sort_by)) {
      patch.sort_by = body.sort_by;
    }
    if (body.sort_dir === 'asc' || body.sort_dir === 'desc') {
      patch.sort_dir = body.sort_dir;
    }

    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from('filter_presets')
      .update(patch)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ filter: data });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update filter';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = getSupabaseServerClient();

    const { error } = await supabase.from('filter_presets').delete().eq('id', id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete filter';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
