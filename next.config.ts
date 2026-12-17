import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Tailwind CSS v4 (Phase 11, 2026-12-17), through its Turbopack loader as Next's own docs give it
  // (node_modules/next/dist/docs/app/getting-started/css.md). Only our own CSS: flag-icons' stylesheet in node_modules is left as it is.
  turbopack: {
    rules: {
      '*.css': { condition: { not: 'foreign' }, loaders: ['@tailwindcss/turbopack'] },
    },
  },
  images: {
    // Dota 2 hero portraits on the match page (Phase 7b). Valve's are 256 × 144 and about 61 KB; our server shrinks each
    // once to the size drawn, about 3 KB, and keeps it. Only Valve's hero folder may be resized, with no query string.
    // Collin approved this file on 2026-12-07. Every other picture on the site is loaded as it is.
    // Phase 8 security review: Valve's server reads "%2F" as "/", so "heroes/**" let any picture on it through
    // ("heroes/..%2F.."). Now only a plain file name in the folder itself: letters, digits, "_" and "-". All 127 heroes pass.
    // Item pictures the same way (added 2026-12-09): Valve's item folder, a plain file name, no query string. Valve's are 88 × 64
    // and about 9 KB; drawn at 22 × 16, each is resized once to 48 wide.
    remotePatterns: [
      { protocol: 'https', hostname: 'cdn.cloudflare.steamstatic.com', port: '', pathname: '/apps/dota2/images/dota_react/heroes/+([a-z0-9_-]).png', search: '' },
      { protocol: 'https', hostname: 'cdn.cloudflare.steamstatic.com', port: '', pathname: '/apps/dota2/images/dota_react/items/+([a-z0-9_-]).png', search: '' },
    ],
    // Next follows a redirect without checking the rule above again. Valve's pictures do not redirect, so none is followed.
    maximumRedirects: 0,
    // Only the two widths the page draws (48px and 34px, at 1x and 2x, round up to 48 and 96). Vercel's free plan resizes
    // 5,000 pictures a month; with any width allowed, one script could use that up. Now at most 127 × 2 × 2 formats,
    // and for items (22px, so 48 at 1x and 2x) 522 × 1 × 2 more.
    imageSizes: [48],
    deviceSizes: [96],
    // A hero's portrait rarely changes. Kept 31 days, so a picture is resized about once a month, not every 4 hours.
    minimumCacheTTL: 2_678_400,
  },
  // Phase 8 security review: no other site may show ours in a frame (a hidden frame could trick a click on Hide scores
  // or Follow), and browsers must not guess file types. The stream players we embed are not affected: these rules are
  // about who frames us. No "Referrer-Policy: no-referrer": YouTube's player needs the referrer.
  headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
      ],
    }];
  },
};

export default nextConfig;
