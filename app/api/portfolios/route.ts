import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import type { Portfolio, PortfolioHolding, Stock } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();

    const [{ data: portfolios, error: pErr }, { data: holdings, error: hErr }] =
      await Promise.all([
        supabase
          .from('portfolios')
          .select('*')
          .order('created_at', { ascending: true }),
        supabase
          .from('portfolio_holdings')
          .select('*, stock:stocks(*)')
          .order('weight', { ascending: false }),
      ]);

    if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });
    if (hErr) return NextResponse.json({ error: hErr.message }, { status: 500 });

    const holdingsByPortfolio = new Map<string, PortfolioHolding[]>();
    for (const raw of holdings ?? []) {
      const h = raw as PortfolioHolding & { stock?: Stock | null };
      const list = holdingsByPortfolio.get(h.portfolio_id) ?? [];
      list.push({
        id: h.id,
        portfolio_id: h.portfolio_id,
        symbol: h.symbol,
        weight: Number(h.weight),
        notes: h.notes ?? '',
        added_at: h.added_at,
        stock: h.stock ?? undefined,
      });
      holdingsByPortfolio.set(h.portfolio_id, list);
    }

    const result: Portfolio[] = (portfolios ?? []).map((p) => ({
      ...(p as Omit<Portfolio, 'holdings'>),
      capital: Number(p.capital),
      holdings: holdingsByPortfolio.get(p.id) ?? [],
    }));

    return NextResponse.json({ portfolios: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load portfolios';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      return NextResponse.json({ error: 'Portfolio name is required.' }, { status: 400 });
    }

    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const capitalRaw = Number(body.capital);
    const capital = Number.isFinite(capitalRaw) && capitalRaw > 0 ? capitalRaw : 100000;

    const supabase = getSupabaseServerClient();
    const { data: portfolio, error } = await supabase
      .from('portfolios')
      .insert({ name, description, capital })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        portfolio: {
          ...portfolio,
          capital: Number(portfolio.capital),
          holdings: [],
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create portfolio';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
