import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFile, traitJsAsJsx } from "wpsjs/vite_plugins"

// https://vitejs.dev/config/
export default defineConfig({
  base: './',
  esbuild: {
    loader: "tsx",
    include: /src\/.*\.[jt]sx?$/,
    exclude: [],
  },
  optimizeDeps: {
    esbuildOptions: {
      loader: { ".js": "jsx", ".ts": "tsx" },
      plugins: [traitJsAsJsx()],
    },
  },
  plugins: [
    copyFile({
      src: 'manifest.xml',
      dest: 'manifest.xml',
    }),
    // copyFile({
    //   src: '/src/doc-chat/ribbon.xml',
    //   dest: 'ribbon.xml',
    // }),
    react()
  ],
  resolve: {
    alias: {
      "@api": fileURLToPath(new URL('./src/_share/api', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      "chat-list": fileURLToPath(new URL('../packages/chat-list', import.meta.url)),
    }
  },
  server: {
    host: '0.0.0.0'
  },
  build: {
    rollupOptions: {
      external: [
        'react',
        'react-dom',
        'echarts',
        'pdfjsLib',
        'Tesseract',
        'lunr',
        'xlsx'
      ],
      output: {
        globals: {
          react: 'React',
          'react-dom': 'ReactDOM',
          echarts: 'echarts',
          pdfjsLib: 'pdfjsLib',
          Tesseract: 'Tesseract',
          lunr: 'lunr',
          xlsx: 'XLSX'
        }
      }
    }
  }
})