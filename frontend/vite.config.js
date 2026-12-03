import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const backend = process.env.BACKEND_URL || 'http://127.0.0.1:8000';

export default defineConfig({
  plugins: [react()],
  // host: true exposes the dev server on the LAN (e.g. http://192.168.1.61:5173).
  // /api (REST + WebSocket) is proxied to the FastAPI backend, so other devices only need port 5173.
  server: {
    host: true, port: 5173, strictPort: true,
    proxy: { '/api': { target: backend, changeOrigin: true, ws: true } },
  },
  preview: { host: true, port: 4173, proxy: { '/api': { target: backend, changeOrigin: true, ws: true } } },
});
