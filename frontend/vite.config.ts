import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    proxy: {
      '^/(api/v1|auth|operations|reports|notifications|overload-actions)(/|[?]|$)':
        loadEnv(mode, '.', 'ADMIN_API_ORIGIN').ADMIN_API_ORIGIN ||
        'http://127.0.0.1:8081',
    },
  },
}));
