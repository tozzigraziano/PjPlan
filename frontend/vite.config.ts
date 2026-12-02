import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// API_PROXY_TARGET permette di puntare il dev server a un backend su un'altra porta (es. e2e su :3100)
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:3000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target: apiTarget, changeOrigin: false, ws: true },
    },
  },
})
