/* eslint-disable no-undef */
/* eslint-disable @typescript-eslint/no-var-requires */
//
// 移动端 dev 配置。与 webpack.mobile.config.js 的变体链保持一致。
//
// 与 enter dev 的两点关键差异：
//
// 1. **不配 proxy**。移动端请求层（site.mobile.ts → SHEET_CHAT_SITE）走的是
//    企业服**绝对地址**（如 http://localhost:3000），请求根本不经过 3001，
//    配 proxy 只会掩盖真实的跨域问题。企业服已开 CORS origin:true，
//    直连即可；若某天预检失败，再临时加代理，不要退回相对路径。
//
// 2. static 额外指向 enterprise-chat/server/public，让 index.mobile.html 里的
//    /lib/... UMD 依赖在 dev 下也能命中（生产由 build-mobile.mjs 拷进 www）。
//
// 端口 3005：3000 企业服、3001 enter dev、3002 桌面服、3005 移动端。
//
const webpack = require('webpack');
const path = require('path');
const minimist = require('minimist');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const { getDevServerStatic } = require('./script/dev-server-static');

const package = require('./package.json');

const argv = minimist(process.argv.slice(2));
const name = argv.name;
const mock = process.env.MOCK === 'true';
const mobileApiBase = process.env.MOBILE_API_BASE || 'http://localhost:3000';

const ExtConfig = {
  'sally-chat': ['.chat.tsx', '.chat.ts'],
};

const ExtArray = ExtConfig[name] || [];
const MockArray = mock ? ['.mock.ts', '.mock.tsx'] : [];
console.log(`Start up ${name} (mobile)`);

function getCssLoaders() {
  return ['style-loader', 'css-loader', 'postcss-loader'];
}

module.exports = {
  mode: 'development',
  entry: [`./static/${name}/index.tsx`],
  output: {
    path: path.resolve(__dirname, `static/${name}/dist`),
    filename: 'index.js',
    publicPath: `http://localhost:3005/`,
  },
  devServer: {
    headers: {
      'Access-Control-Allow-Origin': '*',
    },
    static: [
      ...getDevServerStatic(__dirname),
      {
        directory: path.resolve(__dirname, '../enterprise-chat/server/public'),
        publicPath: '/',
        watch: false,
      },
    ],
    historyApiFallback: true,
    // pdfjs / maplibre 的 "Critical dependency: the request of a dependency is an
    // expression" 是既有告警（enter/desk 同样存在）。默认 overlay 会把整页盖住
    // （z-index 2147483647 的 iframe），移动端仿真下无法点任何按钮，故只让编译错误上屏。
    client: {
      overlay: { errors: true, warnings: false },
    },
    port: 3005,
    hot: true,
  },
  devtool: 'eval-source-map',
  module: {
    rules: [
      {
        test: /\.m?js$/,
        exclude: /(node_modules|bower_components)/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              ['@babel/preset-env', { targets: { chrome: '80' } }],
              '@babel/preset-react',
            ],
            plugins: ['@babel/plugin-transform-runtime', 'styled-jsx/babel'],
          },
        },
      },
      {
        test: /\.tsx?$/,
        exclude: /(node_modules|bower_components)/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              ['@babel/preset-env', { targets: { chrome: '80' } }],
              '@babel/preset-typescript',
              '@babel/preset-react',
            ],
            plugins: ['@babel/plugin-transform-runtime', 'styled-jsx/babel'],
          },
        },
      },
      {
        test: /\.css$/,
        use: getCssLoaders(1),
      },
      {
        test: /\.less$/,
        use: [
          ...getCssLoaders(2),
          {
            loader: 'less-loader',
            options: {
              sourceMap: true,
            },
          },
        ],
      },
      {
        test: /\.scss$/,
        use: [
          ...getCssLoaders(2),
          {
            loader: 'sass-loader',
            options: { sourceMap: true },
          },
        ],
      },
      {
        test: /\.(png|jpg|gif)$/i,
        exclude: path.resolve(
          __dirname,
          '../node_modules/chat-list/assets/icon'
        ),
        use: [
          {
            loader: 'url-loader',
            options: {
              limit: 8192,
            },
          },
        ],
      },
      {
        test: /\.svg$/,
        exclude: /node_modules/,
        use: [
          {
            loader: 'svg-sprite-loader',
            options: {
              symbolId: (filePath) => {
                return `icon-${path.basename(filePath, '.svg')}`;
              },
            },
          },
          'svg-transform-loader',
          'svgo-loader',
        ],
      },
      {
        test: /\.(md|html|txt|text|xsl)$/,
        loader: 'raw-loader',
        options: {},
      },
    ],
  },
  externals: {
    react: 'React',
    'react-dom': 'ReactDOM',
    echarts: 'echarts',
    pdfjsLib: 'pdfjsLib',
    'pdfjs-dist': 'pdfjsLib',
    Tesseract: 'Tesseract',
    lunr: 'lunr',
    xlsx: 'XLSX',
    gapi: 'gapi',
  },
  resolve: {
    mainFields: ['main', 'module'],
    extensions: [
      ...MockArray,
      '.mobile.tsx',
      '.mobile.ts',
      '.enter.tsx',
      '.enter.ts',
      '.only.tsx',
      '.only.ts',
      '.desk.tsx',
      '.desk.ts',
      ...ExtArray,
      '.tsx',
      '.ts',
      '.js',
    ],
    fallback: {
      os: require.resolve('os-browserify/browser'),
      buffer: false,
      child_process: false,
      path: false,
      assert: false,
      crypto: false,
      url: false,
      http: false,
      https: false,
      querystring: false,
      stream: false,
      fs: false,
      zlib: false,
      tty: false,
      util: false,
      net: false,
      log4js: false,
      'graceful-fs': false,
      constants: false,
      events: false,
      cluster: false,
    },
    alias: {
      '@api': [
        path.resolve(__dirname, 'static/_share/api'),
        path.resolve(__dirname, '../packages/chat-list/api'),
      ],
      '@codemirror/state': 'chat-list/node_modules/@codemirror/state',
      'react-dom/server': path.resolve(
        __dirname,
        'node_modules/react-dom/cjs/react-dom-server-legacy.browser.production.min.js'
      ),
    },
  },
  plugins: [
    new webpack.NormalModuleReplacementPlugin(/^node:/, (resource) => {
      resource.request = resource.request.replace(/^node:/, '');
    }),
    new webpack.DefinePlugin({
      VERSION: JSON.stringify(package.version),
      __MOBILE_API_BASE__: JSON.stringify(mobileApiBase),
    }),
    new HtmlWebpackPlugin({
      filename: 'index.html',
      template: `static/${name}/index.mobile.html`,
      inject: 'body',
      scriptLoading: 'module',
    }),
  ],
};
