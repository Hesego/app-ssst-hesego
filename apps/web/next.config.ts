import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@hesego/shared'],
  poweredByHeader: false,
};

export default nextConfig;
