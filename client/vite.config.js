import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  server: {
    watch: { usePolling: true, interval: 500 },
    proxy: { '/api/push': 'http://localhost:3001' },
  },
  plugins: [react(), tailwindcss()],
})
