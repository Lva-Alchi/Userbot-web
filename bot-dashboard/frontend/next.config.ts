import type { NextConfig } from 'next'

const API_URL = process.env.API_URL ?? 'http://127.0.0.1:4000'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Proxy the API and the Socket.IO endpoint through the web origin.
  // Without this the session cookie (SameSite=Lax) is never sent to :4000,
  // so REST calls would 403 and the realtime socket would never authenticate.
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${API_URL}/:path*` },
      { source: '/socket.io/:path*', destination: `${API_URL}/socket.io/:path*` },
    ]
  },
}

export default nextConfig
