import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import type { PortfolioHolding, Stock } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface HoldingInput {
  symbol: string;
  weight: number;
  notes?: string;
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const supabase = getSupabaseServerClient();

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof body.name === 'string' && body.name.trim()) {
      patch.name = body.name.trim();
    }
    if (typeof body.description === 'string') {
      patch.description = body.description.trim();
    }
    if (body.capital !== undefined) {
      const cap = Number(body.capital);
      if (Number.isFinite(cap) && cap > 0) {
        patch.capital = cap;
      }
    }

    const updatePromise = supabase
      .from('portfolios')
      .update(patch)
      .eq('id', id)
      .select()
      .single();

    const existingPromise = Array.isArray(body.holdings)
      ? supabase.from('portfolio_holdings').select('symbol').eq('portfolio_id', id)
      : Promise.resolve({ data: null, error: null });

    const [{ data: updatedPortfolio, error: updateErr }, { data: existingRows }] =
      await Promise.all([updatePromise, existingPromise]);

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    // If holdings array is supplied, sync portfolio_holdings
    if (Array.isArray(body.holdings)) {
      const incoming: HoldingInput[] = [];
      const seen = new Set<string>();

      for (const item of body.holdings as Partial<HoldingInput>[]) {
        if (!item || typeof item.symbol !== 'string') continue;
        const symbol = item.symbol.trim().toUpperCase();
        if (!symbol || seen.has(symbol)) continue;
        seen.add(symbol);
        const w = Number(item.weight);
        incoming.push({
          symbol,
          weight: Number.isFinite(w) ? Math.max(0, Math.min(100, Number(w.toFixed(2)))) : 0,
          notes: typeof item.notes === 'string' ? item.notes.slice(0, 500) : '',
        });
      }

      const toRemove = (existingRows ?? [])
        .map((r) => r.symbol as string)
        .filter((sym) => !seen.has(sym));

      const ops: Promise<{ error: { message: string } | null }>[] = [];

      if (toRemove.length > 0) {
        ops.push(
          Promise.resolve(
            supabase
              .from('portfolio_holdings')
              .delete()
              .eq('portfolio_id', id)
              .in('symbol', toRemove)
          )
        );
      }

      if (incoming.length > 0) {
        const rows = incoming.map((h) => ({
          portfolio_id: id,
          symbol: h.symbol,
          weight: h.weight,
          notes: h.notes ?? '',
        }));

        ops.push(
          Promise.resolve(
            supabase
              .from('portfolio_holdings')
              .upsert(rows, { onConflict: 'portfolio_id,symbol' })
          )
        );
      }

      if (ops.length > 0) {
        const opResults = await Promise.all(ops);
        const opErr = opResults.find((r) => r.error)?.error;
        if (opErr) {
          return NextResponse.json({ error: opErr.message }, { status: 500 });
        }
      }
    }

    const { data: freshHoldings, error: hErr } = await supabase
      .from('portfolio_holdings')
      .select('*, stock:stocks(*)')
      .eq('portfolio_id', id)
      .order('weight', { ascending: false });

    if (hErr) {
      return NextResponse.json({ error: hErr.message }, { status: 500 });
    }

    const holdings: PortfolioHolding[] = (freshHoldings ?? []).map((raw) => {
      const h = raw as PortfolioHolding & { stock?: Stock | null };
      return {
        id: h.id,
        portfolio_id: h.portfolio_id,
        symbol: h.symbol,
        weight: Number(h.weight),
        notes: h.notes ?? '',
        added_at: h.added_at,
        stock: h.stock ?? undefined,
      };
    });

    return NextResponse.json({
      portfolio: {
        ...updatedPortfolio,
        capital: Number(updatedPortfolio.capital),
        holdings,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update portfolio';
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
    const { error } = await supabase.from('portfolios').delete().eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete portfolio';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
