import { NextResponse } from 'next/server';
import { DEFAULT_GROQ_MODEL, isGroqConfigured } from '@/lib/groq';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    configured: isGroqConfigured(),
    model: DEFAULT_GROQ_MODEL,
  });
}
