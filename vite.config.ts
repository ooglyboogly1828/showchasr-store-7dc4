import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    host: '::',
    allowedHosts: true,
    hmr: { clientPort: 443, protocol: 'wss' },
    strictPort: true,
  },
})
