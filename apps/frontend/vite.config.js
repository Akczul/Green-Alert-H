import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { firebaseWorkerPlugin } from './config/firebase-worker-plugin.js';

export default defineConfig(({ mode }) => ({
  plugins: [react(), firebaseWorkerPlugin(loadEnv(mode, process.cwd(), 'VITE_'))],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/components/**', 'src/pages/**'],
      thresholds: { lines: 70, functions: 70, branches: 70, statements: 70 },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-motion': ['motion'],
          'vendor-leaflet': ['leaflet', 'react-leaflet'],
          'vendor-firebase': ['firebase/app', 'firebase/messaging'],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3000',
        ws: true,
        changeOrigin: true,
      },
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
}));
