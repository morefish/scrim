import type { MetadataRoute } from 'next';

// The site is for friends with the address (Phase 8). Every page says "noindex" (`metadata.robots` in `app/layout.tsx`).
// Crawlers may still fetch the pages, or they could not read that. They are kept off the data routes, where each visit
// can cost PandaScore and OpenDota calls.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/api/' } };
}
