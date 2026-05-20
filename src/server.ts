import 'dotenv/config';
// ─── Cofepollar2 — Café Pollar con SDK completo ──────────────────────────
// Demo de integración con CONTROL TOTAL: el merchant arma su propia UI,
// renderiza el QR en su página, polea status con su lógica, decide qué
// mostrar en cada estado.
//
// La apiKey vive SOLO en el server (no llega al browser). El cliente habla
// con este server, y este server habla con Pollar Pay vía @pollar/pay.
// ─────────────────────────────────────────────────────────────────────────

import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
    PollarPayClient,
    PollarPayError,
    buildSep7PayUri,
    buildStellarExpertTxUrl,
    networkFromApiKey,
} from '@pollar/pay';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = parseInt(process.env.PORT || '4100', 10);

const API_KEY = process.env.POLLAR_API_KEY;
if (!API_KEY) {
    console.error('❌ Falta POLLAR_API_KEY en .env. Copiá .env.example → .env y completá.');
    process.exit(1);
}

const pay = new PollarPayClient({
    apiKey: API_KEY,
    baseUrl: process.env.POLLAR_BACKEND_URL,
});

// ─── Catálogo ─────────────────────────────────────────────────────────────
interface Product {
    id: number;
    name: string;
    desc: string;
    price: number;
}
const CATALOG: Product[] = [
    { id: 1, name: 'Espresso',   desc: 'Doble shot, bien cargado.',  price: 2.50 },
    { id: 2, name: 'Capuccino',  desc: 'Leche vaporizada y cocoa.',  price: 4.00 },
    { id: 3, name: 'Latte',      desc: 'Premium con arte.',          price: 5.50 },
    { id: 4, name: 'Bolsa 250g', desc: 'Café molido para llevar.',   price: 18.00 },
];

// ─── Express ──────────────────────────────────────────────────────────────
const app = express();
app.use(express.json());
app.use(express.static(join(__dirname, '..', 'public')));

// Lista productos
app.get('/api/products', (_req, res) => {
    res.json({ products: CATALOG });
});

// Crear intent — el merchant lo hace server-side con su apiKey privada
app.post('/api/checkout', async (req, res) => {
    const { product_id } = req.body ?? {};
    const product = CATALOG.find(p => p.id === product_id);
    if (!product) {
        return res.status(404).json({ error: 'Producto no encontrado' });
    }

    try {
        const intent = await pay.createIntent(product.price, `Café Pollar — ${product.name}`);

        // Armamos el QR SEP-7 acá mismo (el SDK trae el helper).
        // El browser solo recibe la URI ya formada — no necesita conocer issuers.
        const sep7 = buildSep7PayUri(intent.data);

        res.json({
            transaction_id: intent.data.transaction_id,
            wallet_address: intent.data.wallet_address,
            amount: intent.data.amount,
            reason: intent.data.reason,
            expires_at: intent.data.expires_at,
            network: intent.data.network,
            sep7_uri: sep7,
            // checkout_url también está disponible — útil como fallback ("abrir en Pollar")
            hosted_checkout_url: intent.data.checkout_url,
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const code = err instanceof PollarPayError ? err.code : 'UNKNOWN';
        console.error(`[checkout] ${code}: ${msg}`);
        res.status(500).json({ error: msg, code });
    }
});

// Status — el merchant polea acá; el server hace de proxy al SDK
app.get('/api/checkout/:id/status', async (req, res) => {
    try {
        const status = await pay.checkStatus(req.params.id);
        const d = status.data;

        // Si hay forward_tx_hash, sumamos el link al explorer (de nuevo, helper del SDK)
        const explorer_url = d.forward_tx_hash
            ? buildStellarExpertTxUrl(d.forward_tx_hash, pay.network)
            : null;

        res.json({ ...d, explorer_url });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const code = err instanceof PollarPayError ? err.code : 'UNKNOWN';
        res.status(404).json({ error: msg, code });
    }
});

// Health
app.get('/api/health', (_req, res) => {
    res.json({
        ok: true,
        network: networkFromApiKey(API_KEY),
        backend: process.env.POLLAR_BACKEND_URL || '(autoresolved)',
    });
});

app.listen(PORT, () => {
    const net = networkFromApiKey(API_KEY);
    console.log(`☕ Cofepollar2 (SDK full control) corriendo en http://localhost:${PORT}`);
    console.log(`   Red: ${net}`);
    console.log(`   API: ${process.env.POLLAR_BACKEND_URL || '(autoresolved por prefijo apiKey)'}`);
});
