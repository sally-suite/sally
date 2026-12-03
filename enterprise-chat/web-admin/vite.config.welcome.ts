import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

/** Entry portal at site root — assets served under /welcome/ */
export default defineConfig({
  plugins: [react()],
  base: '/welcome/',
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  build: {
    outDir: path.resolve(__dirname, '../server/public/welcome'),
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      input: path.resolve(__dirname, 'welcome.html'),
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-i18next', 'i18next'],
        },
      },
    },
  },
});