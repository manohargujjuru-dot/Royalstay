import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

const backend = process.env.BACKEND_URL || 'http://127.0.0.1:8000';

/**
 * SEO: on `npm run build`, write dist/sitemap.xml and point robots.txt at it.
 * Set SITE_URL to the public address first, e.g.  set SITE_URL=https://www.royalstay.in && npm run build
 */
const PUBLIC_PAGES = ['/', '/about', '/rooms', '/facilities', '/services', '/gallery', '/contact',
  '/rooms/standard', '/rooms/deluxe', '/rooms/premium', '/rooms/suite',
  '/policies/cancellation', '/policies/privacy', '/policies/terms', '/policies/hotel'];
const sitemap = () => ({
  name: 'royal-stay-sitemap',
  apply: 'build',
  generateBundle() {
    const site = (process.env.SITE_URL || '').replace(/\/$/, '');
    if (!site) { this.warn('SITE_URL not set - sitemap.xml skipped (set it to your public address before building for production).'); return; }
    const today = new Date().toISOString().slice(0, 10);
    const urls = PUBLIC_PAGES.map((p) => `  <url><loc>${site}${p}</loc><lastmod>${today}</lastmod><changefreq>${p === '/' || p === '/rooms' ? 'daily' : 'weekly'}</changefreq><priority>${p === '/' ? '1.0' : p.startsWith('/rooms') ? '0.9' : '0.6'}</priority></url>`);
    const xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, '</urlset>', ''].join('\n');
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: xml });
    const robots = `${readFileSync('public/robots.txt', 'utf8').trimEnd()}\n\nSitemap: ${site}/sitemap.xml\n`;
    this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots });
  },
});

export default defineConfig({
  plugins: [react(), sitemap()],
  // host: true exposes the dev server on the LAN (e.g. http://192.168.1.61:5173).
  // /api (REST + WebSocket) is proxied to the FastAPI backend, so other devices only need port 5173.
  server: {
    host: true, port: 5173, strictPort: true,
    proxy: { '/api': { target: backend, changeOrigin: true, ws: true } },
  },
  preview: { host: true, port: 4173, proxy: { '/api': { target: backend, changeOrigin: true, ws: true } } },
});
