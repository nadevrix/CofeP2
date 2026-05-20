'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CATALOG, type Product } from '@/lib/catalog';

interface CheckoutIntent {
  transaction_id: string;
  wallet_address: string;
  amount: string;
  reason: string;
  expires_at: string;
  network: string;
  sep7_uri: string;
  hosted_checkout_url: string;
}

export default function CatalogPage() {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);

  async function buy(product: Product) {
    setBusy(product.id);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: product.id }),
      });
      const data: CheckoutIntent | { error?: string } = await res.json();
      if (!res.ok) throw new Error(('error' in data && data.error) || `HTTP ${res.status}`);

      const intent = data as CheckoutIntent;
      // Cacheamos el intent armado (incluye sep7_uri) para que /checkout/[tx]
      // dibuje el QR sin pegarle de nuevo al server. Si la persona refresca,
      // el checkout reconstruye lo que pueda desde el status.
      sessionStorage.setItem(`intent:${intent.transaction_id}`, JSON.stringify(intent));
      router.push(`/checkout/${intent.transaction_id}`);
    } catch (e) {
      alert(`Error: ${e instanceof Error ? e.message : String(e)}`);
      setBusy(null);
    }
  }

  return (
    <div className="container">
      <header>
        <div className="eyebrow">
          <span>Café Pollar</span>
          <span>·</span>
          <span>SDK con UX custom</span>
        </div>
        <h1>Demo · control total</h1>
        <p className="lede">
          El merchant renderiza su propio QR, polea con su lógica, decide qué mostrar en cada estado. Toda la integración pasa por el SDK <code>@pollar/pay</code>.
        </p>
      </header>

      <section className="grid">
        {CATALOG.map(p => (
          <article key={p.id} className="product">
            <div className="product-name">{p.name}</div>
            <div className="product-desc">{p.desc}</div>
            <div className="price-row">
              <span className="price">{p.price.toFixed(2)}</span>
              <span className="currency">USDC</span>
            </div>
            <button
              className="btn"
              disabled={busy !== null}
              onClick={() => buy(p)}
            >
              {busy === p.id ? 'Generando…' : 'Comprar'}
            </button>
          </article>
        ))}
      </section>

      <div className="info">
        <b>Diferencia con cofepollar1 (Hosted Checkout)</b>
        <br />
        Acá <b>no redirigimos al checkout de Pollar</b> — el merchant arma su propia página con su branding, renderiza el QR adentro de su flujo de compra, y polea status con la lógica que quiera. La apiKey vive server-side (en las API routes de Next.js), el browser solo recibe JSON.
        <br /><br />
        Usá esta integración cuando necesitás: UX propia, sumar pasos custom (ej confirmar dirección antes), embedear el QR en un modal, traduccir mensajes, etc.
      </div>
    </div>
  );
}
