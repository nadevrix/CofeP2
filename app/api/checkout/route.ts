import { NextResponse } from 'next/server';
import { PollarPayError, buildSep7PayUri } from '@pollar/pay';
import { CATALOG } from '@/lib/catalog';
import { pay } from '@/lib/pollar';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const productId = Number(body.product_id);
  const product = CATALOG.find(p => p.id === productId);
  if (!product) {
    return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
  }

  try {
    const intent = await pay.createIntent(product.price, `Café Pollar — ${product.name}`);

    // El QR SEP-7 lo armamos acá con el helper del SDK — el browser nunca
    // necesita conocer issuers ni network passphrases.
    const sep7 = buildSep7PayUri(intent.data);

    return NextResponse.json({
      transaction_id: intent.data.transaction_id,
      wallet_address: intent.data.wallet_address,
      amount: intent.data.amount,
      reason: intent.data.reason,
      expires_at: intent.data.expires_at,
      network: intent.data.network,
      sep7_uri: sep7,
      // hosted_checkout_url queda disponible como fallback ("Abrir en Pollar").
      hosted_checkout_url: intent.data.checkout_url,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const code = err instanceof PollarPayError ? err.code : 'UNKNOWN';
    console.error(`[checkout] ${code}: ${msg}`);
    return NextResponse.json({ error: msg, code }, { status: 500 });
  }
}
