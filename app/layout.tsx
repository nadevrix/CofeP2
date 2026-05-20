import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Café Pollar — SDK demo',
  description: 'Demo del SDK @pollar/pay con UI custom y control total.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
