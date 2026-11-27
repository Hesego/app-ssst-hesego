import path from 'node:path';
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

const nextConfig: NextConfig = {
  output: 'standalone',
  // Trace files from the monorepo root so workspace packages end up in the standalone bundle.
  outputFileTracingRoot: path.join(process.cwd(), '../..'),
  transpilePackages: ['@hesego/shared'],
  poweredByHeader: false,
  // In production the reverse proxy routes /api to the api service.
  // In local development we proxy it here so the browser always calls same-origin /api.
  async rewrites() {
    if (!isDev) return [];
    const apiUrl = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
