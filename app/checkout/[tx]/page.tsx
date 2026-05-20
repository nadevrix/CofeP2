'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';

const POLL_INTERVAL_MS = 4_000;
const TERMINAL = new Set(['completed', 'overpaid', 'underpaid', 'expired', 'refunded', 'anomaly', 'late_anomaly']);

interface Intent {
  transaction_id: string;
  wallet_address: string;
  amount: string;
  reason: string;
  network: string;
  sep7_uri: string;
  hosted_checkout_url: string;
}

interface Status {
  transaction_id: string;
  wallet_address?: string;
  status: string;
  amount_expected?: string;
  amount_paid?: string;
  payout_amount?: string;
  forward_tx_hash?: string | null;
  explorer_url?: string | null;
  reason?: string;
  network?: string;
  time_remaining_seconds?: number;
  is_expired?: boolean;
}

function fmtSecs(s: number) {
  const m = Math.floor(s / 60).toString().padStart(2, '0');
  const r = (s % 60).toString().padStart(2, '0');
  return `${m}:${r}`;
}

export default function CheckoutPage() {
  const { tx } = useParams<{ tx: string }>();
  const [intent, setIntent]   = useState<Intent | null>(null);
  const [status, setStatus]   = useState<Status | null>(null);
  const [secs, setSecs]       = useState<number>(900);
  const [errorMsg, setError]  = useState<string | null>(null);
  const pollRef               = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownRef          = useRef<ReturnType<typeof setInterval> | null>(null);

  // ─── Bootstrap del intent ───────────────────────────────────────────────
  // Primero intentamos hidratar desde sessionStorage (caso normal: el cliente
  // viene del catálogo). Si no, pedimos el status para armar un intent fake
  // — sin sep7_uri, así que el QR no se va a poder regenerar.
  useEffect(() => {
    if (!tx) return;

    let cached: Intent | null = null;
    try {
      const raw = sessionStorage.getItem(`intent:${tx}`);
      if (raw) cached = JSON.parse(raw) as Intent;
    } catch { /* cache corrupta, ignoramos */ }

    if (cached) {
      setIntent(cached);
      return;
    }

    (async () => {
      try {
        const res = await fetch(`/api/checkout/${tx}/status`);
        const s: Status = await res.json();
        if (!res.ok) throw new Error((s as { error?: string }).error || 'fetch falló');
        setIntent({
          transaction_id: s.transaction_id,
          wallet_address: s.wallet_address ?? '',
          amount: s.amount_expected ?? '0',
          reason: s.reason || 'Café Pollar',
          network: s.network || 'TESTNET',
          sep7_uri: '',
          hosted_checkout_url: '#',
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [tx]);

  // ─── Polling ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!intent) return;
    let cancelled = false;

    async function poll() {
      try {
        const res = await fetch(`/api/checkout/${tx}/status`);
        const s: Status = await res.json();
        if (!res.ok) throw new Error((s as { error?: string }).error || 'fetch falló');
        if (cancelled) return;
        setStatus(s);
        if (typeof s.time_remaining_seconds === 'number') setSecs(s.time_remaining_seconds);

        const terminal = TERMINAL.has(s.status) || s.is_expired;
        if (!terminal) {
          pollRef.current = setTimeout(poll, POLL_INTERVAL_MS);
        }
      } catch (e) {
        if (cancelled) return;
        // backoff suave en errores transient (network / 5xx)
        console.error('poll error', e);
        pollRef.current = setTimeout(poll, POLL_INTERVAL_MS * 2);
      }
    }
    poll();
    return () => {
      cancelled = true;
      if (pollRef.current) clearTimeout(pollRef.current);
    };
  }, [intent, tx]);

  // ─── Countdown visual local ──────────────────────────────────────────────
  useEffect(() => {
    if (countdownRef.current) clearInterval(countdownRef.current);
    if (!intent || (status && (TERMINAL.has(status.status) || status.is_expired))) return;
    countdownRef.current = setInterval(() => {
      setSecs(s => Math.max(0, s - 1));
    }, 1000);
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [intent, status]);

  function verifyNow() {
    if (pollRef.current) clearTimeout(pollRef.current);
    // disparamos un poll inmediato remontando el efecto
    setStatus(s => (s ? { ...s } : s));
  }

  function copyUri() {
    if (intent?.sep7_uri) navigator.clipboard.writeText(intent.sep7_uri);
  }

  // ─── Render ──────────────────────────────────────────────────────────────
  if (!tx) {
    return (
      <BackContainer title="Checkout inválido" sub="No se encontró el transaction_id." />
    );
  }
  if (errorMsg) {
    return (
      <BackContainer title="Intent no encontrado" sub={errorMsg}>
        <p style={{ textAlign: 'center' }}>
          <Link className="btn" href="/">Volver al catálogo</Link>
        </p>
      </BackContainer>
    );
  }
  if (!intent) {
    return (
      <BackContainer title="Procesando…" sub="">
        <div className="loading">Generando el intent en Pollar Pay…</div>
      </BackContainer>
    );
  }

  const st = status?.status ?? 'pending';
  const paidSoFar = parseFloat(status?.amount_paid || '0');

  if (st === 'completed' || st === 'overpaid') {
    const isOverpaid = st === 'overpaid';
    return (
      <BackContainer
        title={isOverpaid ? '¡Pago recibido (con excedente)!' : '¡Pago recibido!'}
        sub=""
      >
        <div className="checkout-card">
          <div className="result">
            <div className="check">✓</div>
            <h2>
              {isOverpaid && status?.amount_paid
                ? `Pagaste ${parseFloat(status.amount_paid).toFixed(2)}`
                : 'Pago confirmado'}
            </h2>
            <p>
              {status?.payout_amount
                ? `Llegó ${parseFloat(status.payout_amount).toFixed(2)} USDC a la wallet del comercio.`
                : 'Transacción liquidada on-chain.'}
            </p>
            {status?.explorer_url && (
              <>
                <a className="stellar-link" href={status.explorer_url} target="_blank" rel="noopener noreferrer">
                  Ver en Stellar Expert ↗
                </a>
                <br />
              </>
            )}
            <Link className="btn" href="/">Volver al catálogo</Link>
          </div>
        </div>
      </BackContainer>
    );
  }

  if (status && (TERMINAL.has(st) || status.is_expired)) {
    const LABEL: Record<string, string> = {
      expired: 'Cobro vencido',
      underpaid: 'Pago parcial — vencido',
      refunded: 'Reembolsado',
      anomaly: 'Requiere revisión',
      late_anomaly: 'Requiere revisión',
    };
    return (
      <BackContainer title={LABEL[st] || 'Cobro no completado'} sub="">
        <div className="checkout-card">
          <div className="result failed">
            <div className="check">✗</div>
            <h2>{LABEL[st] || 'No se completó el cobro'}</h2>
            <p>
              {st === 'expired'
                ? 'Pasaron los 15 minutos sin recibir pago.'
                : st === 'underpaid'
                  ? `Llegaron ${paidSoFar.toFixed(2)} USDC parciales antes del timeout. Soporte te va a contactar.`
                  : 'Hubo un inconveniente con el cobro.'}
            </p>
            <Link className="btn" href="/">Volver al catálogo</Link>
          </div>
        </div>
      </BackContainer>
    );
  }

  // ── PENDING ────────────────────────────────────────────────────────────
  return (
    <BackContainer title="Esperando pago" sub={`${intent.reason} · ${intent.network}`}>
      <div className="checkout-card">
        <div className="qr-section">
          {intent.sep7_uri
            ? <QRCodeSVG value={intent.sep7_uri} size={220} level="M" marginSize={2} />
            : <div className="loading" style={{ padding: '60px 20px' }}>QR no disponible — usá el link &quot;Abrir en Pollar&quot;.</div>
          }
          <div className="qr-hint">
            Escaneá con <b>Binance, Meru, Lobstr</b> o cualquier wallet Stellar con USDC.
          </div>
        </div>
        <div className="detail-rows">
          <div className="detail-row">
            <span className="label">Monto a pagar</span>
            <span className="value big">
              {parseFloat(intent.amount).toFixed(2)}{' '}
              <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 400 }}>USDC</span>
            </span>
          </div>
          {paidSoFar > 0 && (
            <div className="detail-row" style={{ color: 'var(--amber)' }}>
              <span className="label">Recibido parcial</span>
              <span className="value">{paidSoFar.toFixed(2)} USDC</span>
            </div>
          )}
          <div className="detail-row">
            <span className="label">Estado</span>
            <span className="value">
              <span className="status-pill pending"><span className="dot"></span> Esperando</span>
            </span>
          </div>
          <div className="detail-row">
            <span className="label">Tiempo restante</span>
            <span className="value">{fmtSecs(secs)}</span>
          </div>
          <div className="detail-row">
            <span className="label">Wallet destino</span>
            <span className="value mono">{intent.wallet_address}</span>
          </div>
        </div>
        <div className="actions">
          <button className="btn" onClick={verifyNow}>Verificar ahora</button>
          <button className="btn btn-ghost" onClick={copyUri} disabled={!intent.sep7_uri}>Copiar URI</button>
          <a
            className="btn btn-ghost"
            href={intent.hosted_checkout_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir en Pollar
          </a>
        </div>
      </div>
    </BackContainer>
  );
}

function BackContainer({
  title, sub, children,
}: { title: string; sub: string; children?: React.ReactNode }) {
  return (
    <div className="container narrow">
      <header>
        <Link href="/" className="back">← Volver al catálogo</Link>
        <h1>{title}</h1>
        {sub && <p className="lede">{sub}</p>}
      </header>
      {children}
    </div>
  );
}
