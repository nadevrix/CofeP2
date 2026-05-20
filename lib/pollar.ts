import { PollarPayClient } from '@pollar/pay';

// Singleton del cliente. La apiKey vive SOLO en el server — nunca llega al
// browser. Las API routes /api/checkout y /api/checkout/[id]/status la usan
// para hablar con el backend de Pollar Pay.
const API_KEY = process.env.POLLAR_API_KEY;
if (!API_KEY) {
  throw new Error(
    'Falta POLLAR_API_KEY. Setea la env var en .env (dev) o en el dashboard de Vercel (prod).',
  );
}

export const pay = new PollarPayClient({
  apiKey: API_KEY,
  baseUrl: process.env.POLLAR_BACKEND_URL,
});

export const API_KEY_PUBLIC = API_KEY;
