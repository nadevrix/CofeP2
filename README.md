# Cofepollar2 — SDK completo con UX custom

Demo de integración con **control total**. El merchant arma su propia UI,
renderiza su QR, polea status con su lógica y branding. Todo pasa por
el SDK `@pollar/pay`.

La apiKey vive **solo en el server** (Next.js API routes). El browser no
la ve nunca.

## Cómo funciona

```
Browser           Next.js API routes           Pollar Pay API
   │                  │                            │
   │  GET /           │ → app/page.tsx             │
   │  POST /api/checkout │ → pay.createIntent()    │
   │                  │ → buildSep7PayUri()        │
   │                  │ ──────────────────────────►│
   │ ← { sep7, ...}   │ ◄──────────────────────────│
   │                  │                            │
   │ → /checkout/[tx] │                            │
   │   <QRCodeSVG sep7>                            │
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

Abrí `http://localhost:3000` → ves el catálogo → comprás → vas al checkout
custom con QR + polling propio.

## Variables de entorno

| Variable | Para qué |
|---|---|
| `POLLAR_API_KEY` | API key publishable de la sucursal (`pub_testnet_…` o `pub_mainnet_…`) |
| `POLLAR_BACKEND_URL` | (opcional) URL del backend Pollar Pay. El SDK la autoresuelve por el prefijo de la apiKey |

La api key la sacás del dashboard:
**https://pp2front.vercel.app/dashboard/avanzado**

## Deploy en Vercel

1. Conectar el repo en Vercel (framework: Next.js, auto-detectado).
2. Settings → Environment Variables → agregar `POLLAR_API_KEY` con el valor de tu sucursal.
3. (Opcional) Agregar `POLLAR_BACKEND_URL` si apuntás a un backend custom.
4. Deploy.

## Endpoints (Next.js API routes)

| Endpoint | Para qué |
|---|---|
| `GET /` | Página catálogo |
| `GET /checkout/[tx]` | Página de checkout custom |
| `GET /api/products` | Lista productos (JSON) |
| `POST /api/checkout` | Crea intent vía SDK + arma `sep7_uri` |
| `GET /api/checkout/[id]/status` | Status actual + `explorer_url` si hay forward_tx_hash |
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
├── app/
│   ├── layout.tsx              ← shell HTML
│   ├── globals.css             ← look completo del comercio
│   ├── page.tsx                ← catálogo (client component)
│   ├── checkout/[tx]/page.tsx  ← QR + polling + countdown
│   └── api/
│       ├── products/route.ts
│       ├── checkout/route.ts
│       ├── checkout/[id]/status/route.ts
│       └── health/route.ts
├── lib/
│   ├── catalog.ts              ← productos hardcoded
│   └── pollar.ts               ← singleton PollarPayClient
├── package.json
├── next.config.ts
├── tsconfig.json
└── README.md
```

## Diferencia con cofepollar1 (Hosted Checkout)

| | cofepollar1 (Hosted) | cofepollar2 (este) |
|---|---|---|
| Quién muestra el QR | Pollar | El propio comercio |
| Backend del merchant | Ninguno (HTML estático) | Next.js API routes |
| Polling | No (Pollar lo hace) | Custom cada 4s |
| Control UX | Mínimo | Total |
| apiKey en browser | Sí (publishable) | No (server-side) |
| Para quién | "Quiero cobrar ya sin programar nada" | "Necesito el QR adentro de mi flujo, con mi branding y mi lógica" |
