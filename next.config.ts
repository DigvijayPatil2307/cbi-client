import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    const api = process.env.SERVER_API_URL ?? 'http://localhost:8080/api/v1';
    return [{ source: '/api/backend/:path*', destination: api + '/:path*' }];
  },
};

export default nextConfig;
