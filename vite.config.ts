import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { galleryMiddleware } from './server/gallery.mjs'
import { accountMiddleware } from './server/account.mjs'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'showchasr-api',
      configureServer(server) {
        server.middlewares.use(accountMiddleware())
        server.middlewares.use(galleryMiddleware())
      },
      configurePreviewServer(server) {
        server.middlewares.use(accountMiddleware())
        server.middlewares.use(galleryMiddleware())
      },
    },
  ],
  base: './',
  server: {
    host: '::',
    allowedHosts: true,
    cors: false,
    hmr: { clientPort: 443, protocol: 'wss' },
    strictPort: true,
  },
  preview: { cors: false },
})
