import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
export default defineConfig({
    plugins: [
        react()
    ],
    base: '/admin/',
    resolve: {
        alias: { '@': path.resolve(__dirname, './src') },
    },
    build: {
        outDir: path.resolve(__dirname, '../server/public/admin'),
        emptyOutDir: true,
        sourcemap: false,
        chunkSizeWarningLimit: 800,
        rollupOptions: {
            output: {
                manualChunks: {
                    'vendor-react': ['react', 'react-dom', 'react-router-dom'],
                    'vendor-charts': ['recharts'],
                    'vendor-forms': ['react-hook-form', '@hookform/resolvers', 'zod'],
                },
            },
        },
    },
    server: {
        port: 5174,
        proxy: {
            '/api': 'http://127.0.0.1:3002',
            '/auth': 'http://127.0.0.1:3002',
        },
    },
});
