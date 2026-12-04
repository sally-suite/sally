import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import {functionsScanner, copyFile, traitJsAsJsx } from "wpsjs/vite_plugins"
import { viteExternalsPlugin } from 'vite-plugin-externals'

// https://vitejs.dev/config/
export default defineConfig({
  base: './',
  esbuild: {
    loader: "tsx",
    include: [
      /src\/.*\.[jt]sx?$/,
      /packages\/chat-list\/.*\.[jt]sx?$/,
    ],
    exclude: [],
  },
  assetsInclude: ['**/*.md'],
  optimizeDeps: {
    esbuildOptions: {
      loader: { 
        ".js": "jsx", 
        ".ts": "tsx",
        ".tsx": "tsx" 
      },
      plugins: [traitJsAsJsx()],
    },
  },
  plugins: [
    copyFile({
      src: 'manifest.xml',
      dest: 'manifest.xml',
    }),
    functionsScanner({
      inputJsPath: 'src/functions/index.js',
      outputJsonPath: 'functions.json',
      namespace: 'AI',
    }),
    react({
      jsxRuntime: 'classic', // 或 'automatic' 根据你的需求
      babel: {
        plugins: [
          ['@babel/plugin-transform-typescript', { isTSX: true }]
        ],
        presets: [
          '@babel/preset-typescript'
        ]
      }
    }),
    viteExternalsPlugin({
      react: "React",
      "react-dom": "ReactDOM",
      echarts: "echarts",
      pdfjsLib: "pdfjsLib",
      Tesseract: "Tesseract",
      lunr: "lunr",
      xlsx: "XLSX",
    }),
  ],
  resolve: {
    alias: {
      "@api": fileURLToPath(new URL('./src/_share/api', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      "chat-list": fileURLToPath(new URL('../packages/chat-list', import.meta.url)),
    },
    extensions: ['.vite.ts','.vite.tsx','.wps.ts','.wps.tsx',".mock.ts",'.mjs', '.js', '.ts', '.jsx', '.tsx', '.json'], // 添加扩展名解析顺序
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
    },
    // 添加 TypeScript 相关构建配置
    target: 'esnext',
    sourcemap: true
  }
})