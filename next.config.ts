import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // El SDK @pollar/pay vive en ../pollar-sdk (file: protocol → symlinkeado).
  // Sin estas dos opciones, Next falla en build con "Module not found"
  // porque el SDK queda fuera del project root.
  transpilePackages: ['@pollar/pay'],
  outputFileTracingRoot: path.resolve(__dirname, '..'),
};

export default nextConfig;
