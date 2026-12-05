import { connection, NextResponse } from 'next/server';
import { isGeminiConfigured } from '@/server/geminiTutor';
import type { HealthResponse } from '@/shared/types';

export async function GET(): Promise<NextResponse<HealthResponse>> {
  if (!process.env.VITEST) {
    await connection();
  }

  return NextResponse.json(
    {
      status: 'ok',
      aiConfigured: isGeminiConfigured(),
    },
    { status: 200 },
  );
}
