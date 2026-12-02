import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const { VITE_DEV_PROXY_TARGET = 'http://localhost:8081' } = loadEnv(mode, process.cwd(), 'VITE_DEV_');
  return {
    plugins: [react()],
    server: {
      allowedHosts: true,
      proxy: {
        '/api': {
          target: VITE_DEV_PROXY_TARGET,
          changeOrigin: true,
          ws: true,
        },
        '/ws': {
          target: VITE_DEV_PROXY_TARGET,
          changeOrigin: true,
          ws: true,
          rewrite: path => path.replace(/^\/ws/, '/api/v1/ws'),
        },
      },
    },
  };
});
