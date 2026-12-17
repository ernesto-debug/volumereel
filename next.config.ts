import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === 'development'

// One policy for every page. Pages here are prerendered, so there is no per-request
// nonce: inline scripts are allowed ('unsafe-inline', which Next's own boot scripts need),
// but scripts, styles, fonts, frames and fetches can only come from this site.
// The Google Storage host in img-src is for the covers on the old format pages.
const CSP = [
  "default-src 'self'",
  // ship-or-die.com: the hackathon's traffic verification tag (Dec 1 2026). It posts the page path, the referrer's origin and utm tags. Remove both entries when the hackathon ends.
  `script-src 'self' 'unsafe-inline' https://www.ship-or-die.com${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://storage.googleapis.com",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  // Beacon is the owner's own analytics. The tracker itself is served from this site (public/js/beacon.js); only its event posts leave.
  `connect-src 'self' https://beacon-analytics-one.vercel.app https://www.ship-or-die.com${isDev ? ' ws:' : ''}`,
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ')

const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: CSP },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
]

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }]
  },
  cacheComponents: true,
  partialPrefetching: true,
  // VolumeReel is only reactions now. The older pages still exist in the code but nothing links to them.
  async redirects() {
    return [
      ...["/formats", "/f/:id", "/apps", "/apps/:slug", "/start", "/logos"].map((source) => ({
        source,
        destination: "/reactions",
        permanent: false,
      })),
      // The license key page and the MCP setup page are gone: API keys and the docs replace them.
      { source: "/api-key", destination: "/api-keys", permanent: false },
      { source: "/connect", destination: "/docs", permanent: false },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
