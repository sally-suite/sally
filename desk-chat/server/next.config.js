const path = require('path');

/**
 * @type {import('next-react-svg').NextReactSvgConfig}
 */
const nextReactSvgConfig = {
  include: path.resolve(__dirname, 'public/icons'),
};

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {},
  output: 'standalone',
  // include: ["docs/**/*.md"],
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: false,
  },
  outputFileTracingRoot: path.join(__dirname),
  // 如果需要静态资源优化
  images: {
    unoptimized: true,
  },
  serverRuntimeConfig: {
    appRootDir: __dirname,
  },
  async rewrites() {
    return [
      {
        source: '/chat',
        destination: '/sally-chat/sally-chat/index.html',
      },
      {
        source: '/admin',
        destination: '/admin/models',
      },
    ];
  },
  webpack: (config) => {
    config.module.rules.push({
      test: /\.(txt|xml)$/,
      type: 'asset/source',
    });
    return config;
  },
};

module.exports = nextConfig;
