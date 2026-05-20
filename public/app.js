// ─── Catálogo home ────────────────────────────────────────────────────────
// Pide los productos al server, los renderiza, y al hacer click "Comprar"
// crea el intent vía /api/checkout y redirige a /checkout.html?tx=...
// ─────────────────────────────────────────────────────────────────────────

const $cat = document.getElementById('catalog');

async function loadCatalog() {
  const res = await fetch('/api/products');
  const { products } = await res.json();
  $cat.innerHTML = products.map(p => `
    <article class="product">
      <div class="product-name">${p.name}</div>
      <div class="product-desc">${p.desc}</div>
      <div class="price-row">
        <span class="price">${p.price.toFixed(2)}</span>
        <span class="currency">USDC</span>
      </div>
      <button class="btn" data-id="${p.id}">Comprar</button>
    </article>
  `).join('');

  $cat.querySelectorAll('button[data-id]').forEach(btn => {
    btn.addEventListener('click', () => buy(parseInt(btn.dataset.id, 10), btn));
  });
}

async function buy(productId, btn) {
  btn.disabled = true;
  const original = btn.textContent;
  btn.textContent = 'Generando…';

  try {
    const res = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: productId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

    // El backend ya nos dio el intent armado con sep7_uri. Lo guardamos en
    // sessionStorage para que /checkout.html lo dibuje sin volver a pedirlo.
    sessionStorage.setItem(`intent:${data.transaction_id}`, JSON.stringify(data));
    window.location.href = `/checkout.html?tx=${data.transaction_id}`;
  } catch (e) {
    alert(`Error: ${e.message}`);
    btn.disabled = false;
    btn.textContent = original;
  }
}

loadCatalog();
