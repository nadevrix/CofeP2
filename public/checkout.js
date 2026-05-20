// ─── Página de checkout custom ────────────────────────────────────────────
// Toda la UX la renderiza el merchant:
//   - QR del SEP-7 URI dibujado con qrcode.min.js (no Pollar)
//   - Polling propio cada 4s contra /api/checkout/:id/status
//   - Estados visuales custom para pending / completed / overpaid / failed
//
// El server solo proxya al SDK — la lógica de presentación es 100% del merchant.
// ─────────────────────────────────────────────────────────────────────────

const POLL_INTERVAL_MS = 4_000;
const TERMINAL = new Set(['completed', 'overpaid', 'underpaid', 'expired', 'refunded', 'anomaly', 'late_anomaly']);

const $title = document.getElementById('checkout-title');
const $sub   = document.getElementById('checkout-sub');
const $area  = document.getElementById('checkout-area');

const params = new URLSearchParams(location.search);
const txId = params.get('tx');

if (!txId) {
  $title.textContent = 'Checkout inválido';
  $sub.textContent = 'No se encontró el transaction_id.';
  $area.innerHTML = '';
}

// El intent ya vino pre-cargado del catálogo. Si la persona refresca, lo
// reconstruimos pidiéndolo al server.
function getCachedIntent() {
  try {
    const cached = sessionStorage.getItem(`intent:${txId}`);
    return cached ? JSON.parse(cached) : null;
  } catch { return null; }
}

let pollTimer = null;

function fmtSecs(s) {
  const m = Math.floor(s / 60).toString().padStart(2, '0');
  const r = (s % 60).toString().padStart(2, '0');
  return `${m}:${r}`;
}

function renderPending(intent, status) {
  const remaining = status?.time_remaining_seconds ?? 900;
  const paidSoFar = parseFloat(status?.amount_paid || '0');

  $title.textContent = 'Esperando pago';
  $sub.textContent = `${intent.reason} · ${intent.network}`;

  $area.innerHTML = `
    <div class="checkout-card">
      <div class="qr-section">
        <canvas id="qr-canvas"></canvas>
        <div class="qr-hint">
          Escaneá con <b>Binance, Meru, Lobstr</b> o cualquier wallet Stellar con USDC.
        </div>
      </div>
      <div class="detail-rows">
        <div class="detail-row">
          <span class="label">Monto a pagar</span>
          <span class="value big">${parseFloat(intent.amount).toFixed(2)} <span style="font-size:13px;color:var(--muted);font-weight:400;">USDC</span></span>
        </div>
        ${paidSoFar > 0 ? `
          <div class="detail-row" style="color:var(--amber);">
            <span class="label">Recibido parcial</span>
            <span class="value">${paidSoFar.toFixed(2)} USDC</span>
          </div>` : ''}
        <div class="detail-row">
          <span class="label">Estado</span>
          <span class="value">
            <span class="status-pill pending"><span class="dot"></span> Esperando</span>
          </span>
        </div>
        <div class="detail-row">
          <span class="label">Tiempo restante</span>
          <span class="value" id="countdown">${fmtSecs(remaining)}</span>
        </div>
        <div class="detail-row">
          <span class="label">Wallet destino</span>
          <span class="value mono">${intent.wallet_address}</span>
        </div>
      </div>
      <div class="actions">
        <button class="btn" id="verify-btn">Verificar ahora</button>
        <button class="btn btn-ghost" id="copy-btn">Copiar URI</button>
        <a class="btn btn-ghost" href="${intent.hosted_checkout_url}" target="_blank" rel="noopener">Abrir en Pollar</a>
      </div>
    </div>
  `;

  // Dibuja el QR con qrcode.min.js — completamente del lado del merchant
  const canvas = document.getElementById('qr-canvas');
  window.QRCode.toCanvas(canvas, intent.sep7_uri, {
    width: 220,
    margin: 2,
    errorCorrectionLevel: 'M',
  }, (err) => { if (err) console.error('QR render error', err); });

  document.getElementById('verify-btn').addEventListener('click', () => poll(intent, true));
  document.getElementById('copy-btn').addEventListener('click', () => {
    navigator.clipboard.writeText(intent.sep7_uri);
  });

  // Countdown visual local — no requiere round-trip al server
  startCountdown(remaining);
}

let countdownTimer = null;
function startCountdown(initialSecs) {
  if (countdownTimer) clearInterval(countdownTimer);
  let secs = initialSecs;
  countdownTimer = setInterval(() => {
    secs -= 1;
    const el = document.getElementById('countdown');
    if (el) el.textContent = fmtSecs(Math.max(0, secs));
    if (secs <= 0) clearInterval(countdownTimer);
  }, 1000);
}

function renderSuccess(intent, status, isOverpaid) {
  $title.textContent = isOverpaid ? '¡Pago recibido (con excedente)!' : '¡Pago recibido!';
  $sub.textContent = '';

  $area.innerHTML = `
    <div class="checkout-card">
      <div class="result">
        <div class="check">✓</div>
        <h2>${isOverpaid ? `Pagaste ${parseFloat(status.amount_paid).toFixed(2)}` : 'Pago confirmado'}</h2>
        <p>${status.payout_amount ? `Llegó ${parseFloat(status.payout_amount).toFixed(2)} USDC a la wallet del comercio.` : 'Transacción liquidada on-chain.'}</p>
        ${status.explorer_url ? `<a class="stellar-link" href="${status.explorer_url}" target="_blank" rel="noopener">Ver en Stellar Expert ↗</a><br>` : ''}
        <a class="btn" href="/">Volver al catálogo</a>
      </div>
    </div>
  `;
}

function renderFailed(intent, status) {
  const STATUS_LABEL = {
    expired: 'Cobro vencido',
    underpaid: 'Pago parcial — vencido',
    refunded: 'Reembolsado',
    anomaly: 'Requiere revisión',
    late_anomaly: 'Requiere revisión',
  };
  $title.textContent = STATUS_LABEL[status.status] || 'Cobro no completado';
  $sub.textContent = '';

  $area.innerHTML = `
    <div class="checkout-card">
      <div class="result failed">
        <div class="check">✗</div>
        <h2>${STATUS_LABEL[status.status] || 'No se completó el cobro'}</h2>
        <p>${status.status === 'expired'
          ? 'Pasaron los 15 minutos sin recibir pago.'
          : status.status === 'underpaid'
            ? `Llegaron ${parseFloat(status.amount_paid).toFixed(2)} USDC parciales antes del timeout. Soporte te va a contactar.`
            : 'Hubo un inconveniente con el cobro.'}</p>
        <a class="btn" href="/">Volver al catálogo</a>
      </div>
    </div>
  `;
}

async function poll(intent, manual = false) {
  if (manual && pollTimer) clearTimeout(pollTimer);

  try {
    const res = await fetch(`/api/checkout/${txId}/status`);
    const status = await res.json();
    if (!res.ok) throw new Error(status.error || 'fetch falló');

    if (status.status === 'completed') {
      renderSuccess(intent, status, false);
      return;
    }
    if (status.status === 'overpaid') {
      renderSuccess(intent, status, true);
      return;
    }
    if (TERMINAL.has(status.status) || status.is_expired) {
      renderFailed(intent, status);
      return;
    }

    // sigue pending — actualizamos el monto parcial si cambió
    const partialEl = $area.querySelector('.status-pill');
    if (partialEl && parseFloat(status.amount_paid || '0') > 0) {
      // Re-renderizamos para mostrar el parcial sin perder el QR
      renderPending(intent, status);
      return;
    }

    pollTimer = setTimeout(() => poll(intent), POLL_INTERVAL_MS);
  } catch (e) {
    console.error('poll error:', e);
    pollTimer = setTimeout(() => poll(intent), POLL_INTERVAL_MS * 2);
  }
}

async function init() {
  if (!txId) return;

  let intent = getCachedIntent();
  // Si no tenemos cache (refresh / link directo), reconstruimos consultando
  // el status — trae wallet_address, amount, etc para armar la página.
  if (!intent) {
    try {
      const res = await fetch(`/api/checkout/${txId}/status`);
      const status = await res.json();
      if (!res.ok) throw new Error(status.error || 'fetch falló');
      // Armamos un intent fake usando los datos del status (sin sep7_uri).
      // En este caso no tenemos el sep7_uri original — el merchant tendría que
      // rearmarlo, o caemos al hosted_checkout_url. Para el demo basta.
      intent = {
        transaction_id: status.transaction_id,
        wallet_address: status.wallet_address,
        amount: status.amount_expected,
        reason: status.reason || 'Café Pollar',
        network: status.network || 'TESTNET',
        sep7_uri: '', // sin URI cacheada — el QR no se va a poder regenerar
        hosted_checkout_url: '#',
      };
    } catch (e) {
      $title.textContent = 'Intent no encontrado';
      $sub.textContent = e.message;
      $area.innerHTML = '<p style="text-align:center"><a class="btn" href="/">Volver al catálogo</a></p>';
      return;
    }
  }

  // Primera renderización + arranque del polling
  renderPending(intent, null);
  poll(intent);
}

init();
