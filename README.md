# QARP Terminal — Quality at a Reasonable Price Dashboard

An institutional-grade **Quality at a Reasonable Price (QARP)** US equity screener, custom filter workbench, and model portfolio studio built with **Next.js App Router**, **Supabase Postgres**, **Vercel**, and optional **Groq LLM** intelligence.

## Key Features

- **Live Free US Equity Fundamentals**: Pulls top 600 NYSE & NASDAQ common equities (Market Cap >= $2B) from the free TradingView US Equity Scanner API (`https://scanner.tradingview.com/america/scan`) with one-click **Refresh Data** syncing into Supabase Postgres.
- **Transparent QARP Composite Score (0–100)**: Combines a **Quality Pillar (0–50)** (ROIC, ROE, Gross/Operating/FCF Margins, Debt/Equity, Current Ratio) and a **Valuation Pillar (0–50)** (P/E, EV/EBITDA, FCF Yield, PEG).
- **Pre-Defined & Custom Screening Filters**: Includes 5 built-in QARP presets (*Classic QARP Compounders*, *Buffett Wide-Moat Value*, *GARP Cash-Flow Machines*, *Defensive Quality Dividend*, *Deep Quality Value*) — modify any threshold live, save changes, or create unlimited custom filters persisted in Supabase.
- **Quality × Valuation Sweet-Spot Map**: Interactive scatter visualization plotting Quality vs. Valuation scores or ROIC % vs. P/E multiples.
- **Model Portfolio Studio**: Construct multiple weighted portfolios, set target investment capital, apply Equal Weight or QARP-Score Weighting, inspect weighted portfolio fundamentals & sector allocation, and export to CSV.
- **Optional Groq AI Co-Pilot**:
  - **AI Natural-Language Screen Builder**: Describe your ideal QARP screen in plain English and generate structured filter rules.
  - **AI QARP Stock Research Memo**: Generate an instant institutional moat, valuation, and red-flag memo for any stock.
  - **AI Model Portfolio Critic**: Get a CIO-level critique of sector concentration, valuation balance, and candidate swaps.

## Environment Variables

Configure these in **Vercel Project Settings -> Environment Variables** (or `.env.local` locally):

| Variable | Required | Description |
| --- | --- | --- |
| `SUPABASE_URL` | Yes | Your Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Yes | Your Supabase publishable (`sb_publishable_...`) or anon key |
| `GROQ_API_KEY` | Optional | Groq API key to enable AI Screen Builder, Stock Thesis, and Portfolio Critic |
| `GROQ_MODEL` | Optional | Groq model ID (defaults to `llama-3.3-70b-versatile`) |

## Local Development

```bash
npm install
cp .env.example .env.local
# Fill in SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and optionally GROQ_API_KEY
npm run dev
```
