import { NextResponse } from 'next/server';
import { getActiveGroqModel, isGroqConfigured } from '@/lib/groq';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    configured: isGroqConfigured(),
    model: getActiveGroqModel(),
  });
}
