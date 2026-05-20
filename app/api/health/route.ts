import { NextResponse } from 'next/server';
import { networkFromApiKey } from '@pollar/pay';
import { API_KEY_PUBLIC } from '@/lib/pollar';

export async function GET() {
  return NextResponse.json({
    ok: true,
    network: networkFromApiKey(API_KEY_PUBLIC),
    backend: process.env.POLLAR_BACKEND_URL || '(autoresolved)',
  });
}
