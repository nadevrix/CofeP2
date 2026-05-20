import { NextResponse } from 'next/server';
import { PollarPayError, buildStellarExpertTxUrl } from '@pollar/pay';
import { pay } from '@/lib/pollar';

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  try {
    const status = await pay.checkStatus(id);
    const d = status.data;

    // Si ya se completó el forward al merchant, sumamos el link al explorer
    // — otro helper del SDK para no hardcodear URLs.
    const explorer_url = d.forward_tx_hash
      ? buildStellarExpertTxUrl(d.forward_tx_hash, pay.network)
      : null;

    return NextResponse.json({ ...d, explorer_url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const code = err instanceof PollarPayError ? err.code : 'UNKNOWN';
    return NextResponse.json({ error: msg, code }, { status: 404 });
  }
}
