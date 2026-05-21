import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Finance-SAHAYAK frontend — port 5174
// (SAHAYAK-AI frontend uses 5173, so we use the next one)
//
// The proxy rewrites /api/* → http://localhost:8001 so the
// frontend never hard-codes the backend port; just use /api/...
// in fetch calls, or keep the VITE_BACKEND_URL env var approach below.

export default defineConfig({
  plugins: [react()],

  server: {
    port: 5174,        // distinct from SAHAYAK-AI (5173)
    strictPort: true,  // fail fast instead of silently bumping to 5175

    proxy: {
      // Any request to /api/* or /health is forwarded to Finance-SAHAYAK backend
      '/api': {
        target: 'http://localhost:8001',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:8001',
        changeOrigin: true,
      },
    },
  },

  preview: {
    port: 5174,
  },

  define: {
    // Makes VITE_BACKEND_URL available as import.meta.env.VITE_BACKEND_URL
    // Falls back to 8001 if not set in .env.local
    '__BACKEND_PORT__': JSON.stringify(process.env.VITE_BACKEND_PORT || '8001'),
  },
})
