import type { NextConfig } from 'next';

const API = process.env.API_URL ?? 'http://localhost:3000';

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${API}/api/:path*` },
    ];
  },
};

export default nextConfig;
