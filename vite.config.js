import { defineConfig } from 'vite';

// base './' makes the build work from any static host or sub-folder
// (GitHub Pages, Netlify, Vercel, itch.io, a plain web server…).
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    assetsInlineLimit: 0, // keep flags/brand images as real files (lazy, cacheable)
    chunkSizeWarningLimit: 900,
  },
  server: { host: true },
});
