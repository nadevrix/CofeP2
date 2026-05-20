# Cofepollar2 — SDK completo con UX custom

Demo de integración con **control total**. El merchant arma su propia UI,
renderiza su QR, polea status con su lógica y branding. Todo pasa por
el SDK `@pollar/pay`.

La apiKey vive **solo en el server** (Express). El browser no la ve nunca.

## Cómo funciona

```
Browser           Express + SDK              Pollar Pay API
   │                  │                            │
   │  GET /           │ → sirve index.html         │
   │  POST /checkout  │ → pay.createIntent()       │
   │                  │ → buildSep7PayUri()        │
   │                  │ ──────────────────────────►│
   │ ← { sep7, ...}   │ ◄──────────────────────────│
   │                  │                            │
   │ → /checkout.html?tx=xxx                       │
   │   renderQR(sep7)                              │
   │   poll /status   │ → pay.checkStatus()        │
   │                  │ ──────────────────────────►│
   │ ← status         │ ◄──────────────────────────│
```

## Setup

```bash
npm install
cp .env.example .env
# Editar .env con tu POLLAR_API_KEY
npm run dev
```

Abrí `http://localhost:4100` → ves el catálogo → comprás → vas al checkout
custom con QR + polling propio.

## Variables de entorno

| Variable | Para qué |
|---|---|
| `POLLAR_API_KEY` | API key publishable de la sucursal (`pub_testnet_…` o `pub_mainnet_…`) |
| `POLLAR_BACKEND_URL` | (opcional) URL del backend Pollar Pay. El SDK la autoresuelve por el prefijo de la apiKey |
| `PORT` | Puerto local (default 4100) |

La api key la sacás del dashboard:
**https://pp2front.vercel.app/dashboard/avanzado**

## Endpoints del backend (Express)

| Endpoint | Para qué |
|---|---|
| `GET /` | Página catálogo |
| `GET /api/products` | Lista productos (JSON) |
| `POST /api/checkout` | Crea intent vía SDK + arma `sep7_uri` |
| `GET /api/checkout/:id/status` | Status actual + `explorer_url` si hay forward_tx_hash |
| `GET /api/health` | Sanity check (red, backend, etc.) |

## Helpers del SDK que se usan

- `PollarPayClient.createIntent(amount, reason)` — crea el cobro
- `PollarPayClient.checkStatus(transactionId)` — polea el estado
- `PollarPayClient.network` — getter de la red derivada de la apiKey
- `buildSep7PayUri(intent)` — arma la URI `web+stellar:pay?…` para el QR
- `buildStellarExpertTxUrl(hash, network)` — link al hash en el explorer
- `networkFromApiKey(apiKey)` — deriva red sin esperar un intent

## Estructura

```
cofepollar2/
├── src/
│   └── server.ts         ← Express + SDK (~120 líneas)
├── public/
│   ├── index.html        ← catálogo (HTML + CSS)
│   ├── checkout.html     ← shell del checkout
│   ├── app.js            ← lógica del catálogo
│   ├── checkout.js       ← render QR + polling propio (~180 líneas)
│   └── styles.css        ← look completo del comercio
├── package.json
├── tsconfig.json
└── README.md
```

## Diferencia con cofepollar1 (Hosted Checkout)

| | cofepollar1 (Hosted) | cofepollar2 (este) |
|---|---|---|
| Quién muestra el QR | Pollar | El propio comercio |
| Backend del merchant | Ninguno (HTML estático) | Node + Express |
| Polling | No (Pollar lo hace) | Custom cada 4s |
| Control UX | Mínimo | Total |
| apiKey en browser | Sí (publishable) | No (server-side) |
| Líneas de código | ~250 | ~500 |
| Para quién | "Quiero cobrar ya sin programar nada" | "Necesito el QR adentro de mi flujo, con mi branding y mi lógica" |
