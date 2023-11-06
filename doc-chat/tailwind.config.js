/* eslint-disable */

const path = require('path');

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class'],
  content: [
    './static/**/*.{ts,tsx}',
    '../node_modules/chat-list/**/*.{ts,tsx}',
    '../node_modules/openkey/**/*.{ts,tsx}',
    '../node_modules/license/**/*.{ts,tsx}',
    // '../packages/**/*.{ts,tsx}',
  ],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1400px',
      },
    },
    extend: {
      width: {
        card: '280px', // 自定义宽度为 200 像素
      },
      colors: {
        // background: 'hsl(var(--background))',
        // foreground: 'hsl(var(--foreground))',
        primary: 'var(--brand-1)',
        secondary: 'var(--brand-2)',
        code: '#ededed',
      },
    },
  },
  plugins: [],
  experimental: {
    optimizeUniversalDefaults: true,
  },
};
