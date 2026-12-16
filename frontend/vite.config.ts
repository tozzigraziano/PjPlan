import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// API_PROXY_TARGET permette di puntare il dev server a un backend su un'altra porta (es. e2e su :3100)
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:3000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // host: true = in ascolto su tutte le interfacce, così l'app è raggiungibile da altri PC della rete (http://<IP>:5173)
  server: {
    host: true,
    proxy: {
      '/api': { target: apiTarget, changeOrigin: false, ws: true },
    },
  },
  preview: {
    host: true,
  },
})
