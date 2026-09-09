import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Static SPA. No SSR, no Node runtime at serve time:
// deployable to ChatGPT Sites / Cloudflare, or any plain LAMP docroot.
export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist', assetsDir: 'assets', target: 'es2020' },
  server: { port: 5173 },
})
