import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const COMPILER_TARGET = process.env.COMPILER_SERVICE_URL || 'http://127.0.0.1:4199'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api/compiler': {
        target: COMPILER_TARGET,
        changeOrigin: true,
      },
    },
  },
  preview: {
    proxy: {
      '/api/compiler': {
        target: COMPILER_TARGET,
        changeOrigin: true,
      },
    },
  },
})
