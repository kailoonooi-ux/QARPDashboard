import { NextResponse } from 'next/server';
import { callGroqJson, GroqConfigError } from '@/lib/groq';
import type { AIStockThesis, Stock } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const stock = body.stock as Stock | undefined;

    if (!stock || !stock.symbol) {
      return NextResponse.json({ error: 'Stock fundamentals payload is required.' }, { status: 400 });
    }

    const systemPrompt = `You are a disciplined institutional QARP (Quality at a Reasonable Price) equity research analyst.
Evaluate the provided company strictly through a QARP lens using the exact financial metrics supplied. Be sharp, objective, and specific—cite the actual numbers (ROIC, margins, P/E, EV/EBITDA, PEG, FCF yield, Debt/Equity, growth).

Return strictly valid JSON with shape:
{
  "verdict": "Strong QARP" | "Fair QARP" | "Quality but Expensive" | "Value Trap Risk" | "Speculative",
  "headline": "Crisp 1-sentence executive takeaway",
  "moatAndQuality": "2-3 sentences evaluating capital efficiency (ROIC/ROE), margins, FCF conversion, and balance sheet strength.",
  "valuationView": "2-3 sentences evaluating whether current multiples (P/E, EV/EBITDA, PEG, FCF yield) offer a reasonable price / margin of safety.",
  "keyRisks": ["Risk 1", "Risk 2", "Risk 3"],
  "catalysts": ["Catalyst 1", "Catalyst 2"],
  "convictionScore": 1-10 integer
}`;

    const userPrompt = `Analyze this equity for QARP suitability:
Ticker: ${stock.symbol} (${stock.name})
Sector / Industry: ${stock.sector ?? 'N/A'} / ${stock.industry ?? 'N/A'}
Price: $${stock.price ?? 'N/A'} | Market Cap: ${stock.market_cap ? `$${(stock.market_cap / 1e9).toFixed(1)}B` : 'N/A'}
Composite Scores: QARP ${stock.qarp_score}/100 (Quality ${stock.quality_score}/50, Valuation ${stock.value_score}/50)
Quality: ROIC ${stock.roic ?? 'N/A'}%, ROE ${stock.roe ?? 'N/A'}%, Gross Margin ${stock.gross_margin ?? 'N/A'}%, Operating Margin ${stock.operating_margin ?? 'N/A'}%, Net Margin ${stock.net_margin ?? 'N/A'}%, FCF Margin ${stock.fcf_margin ?? 'N/A'}%
Valuation: P/E ${stock.pe_ratio ?? 'N/A'}x, PEG ${stock.peg_ratio ?? 'N/A'}x, EV/EBITDA ${stock.ev_ebitda ?? 'N/A'}x, FCF Yield ${stock.fcf_yield ?? 'N/A'}%, P/FCF ${stock.p_fcf ?? 'N/A'}x, P/B ${stock.pb_ratio ?? 'N/A'}x
Health: Debt/Equity ${stock.debt_to_equity ?? 'N/A'}x, Current Ratio ${stock.current_ratio ?? 'N/A'}x
Growth & Market: Revenue Growth YoY ${stock.revenue_growth ?? 'N/A'}%, EPS Growth YoY ${stock.eps_growth ?? 'N/A'}%, Dividend Yield ${stock.dividend_yield ?? 'N/A'}%, Beta ${stock.beta ?? 'N/A'}, 1Y Perf ${stock.perf_1y ?? 'N/A'}%`;

    const thesis = await callGroqJson<AIStockThesis>(systemPrompt, userPrompt);
    return NextResponse.json({ thesis });
  } catch (err) {
    if (err instanceof GroqConfigError) {
      return NextResponse.json({ error: err.message, code: 'GROQ_NOT_CONFIGURED' }, { status: 503 });
    }
    const message = err instanceof Error ? err.message : 'Failed to generate AI stock thesis';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
