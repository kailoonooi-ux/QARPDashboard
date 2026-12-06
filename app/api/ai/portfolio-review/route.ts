import { NextResponse } from 'next/server';
import { callGroqJson, GroqConfigError } from '@/lib/groq';
import type { AIPortfolioReview } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { portfolioName, capital, metrics, holdings, topCandidates } = body;

    if (!Array.isArray(holdings) || holdings.length === 0) {
      return NextResponse.json(
        { error: 'Add at least one holding to your model portfolio before requesting an AI review.' },
        { status: 400 }
      );
    }

    const systemPrompt = `You are a Chief Investment Officer specializing in Quality at a Reasonable Price (QARP) portfolio construction.
Review the user's model portfolio holdings, sector weights, and aggregate fundamentals. Be constructive, quantitative, and concrete. If suggesting additions or replacements, prioritize tickers from the provided screened QARP candidates list.

Return strictly valid JSON with shape:
{
  "overallGrade": "A+" | "A" | "A-" | "B+" | "B" | "B-" | "C+" | "C",
  "summary": "2-3 sentence executive portfolio critique citing weighted ROIC, P/E, QARP score, and sector diversification.",
  "strengths": ["Strength 1", "Strength 2", "Strength 3"],
  "risks": ["Risk 1", "Risk 2", "Risk 3"],
  "suggestions": [
    { "action": "Add" | "Trim" | "Replace" | "Rebalance", "symbol": "TICKER", "detail": "Concise actionable reason." }
  ]
}`;

    const userPrompt = `Model Portfolio: ${portfolioName} (Capital: $${capital})
Aggregate Portfolio Metrics: ${JSON.stringify(metrics)}
Current Holdings: ${JSON.stringify(holdings)}
Top Screened QARP Candidates Not Yet in Portfolio: ${JSON.stringify(topCandidates ?? [])}`;

    const review = await callGroqJson<AIPortfolioReview>(systemPrompt, userPrompt);
    return NextResponse.json({ review });
  } catch (err) {
    if (err instanceof GroqConfigError) {
      return NextResponse.json({ error: err.message, code: 'GROQ_NOT_CONFIGURED' }, { status: 503 });
    }
    const message = err instanceof Error ? err.message : 'Failed to review portfolio';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
