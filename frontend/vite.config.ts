import { defineConfig } from 'vite'

export default defineConfig({
  server: { proxy: { '/api/v1': process.env.ADMIN_API_ORIGIN || 'http://127.0.0.1:8081' } }
})
