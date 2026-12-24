/* eslint-disable no-undef */
/* eslint-disable @typescript-eslint/no-var-requires */
const webpack = require('webpack');
const path = require('path');
const fs = require('fs');
const minimist = require('minimist');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const HtmlInlineScriptPlugin = require('html-inline-script-webpack-plugin');
const BundleAnalyzerPlugin =
  require('webpack-bundle-analyzer').BundleAnalyzerPlugin;
const CopyWebpackPlugin = require('copy-webpack-plugin');
const { getDevServerStatic } = require('./script/dev-server-static');

const package = require('./package.json');

const argv = minimist(process.argv.slice(2));
const name = argv.name;
const mock = process.env.MOCK === 'true';

const ExtConfig = {
  'sally-chat': ['.chat.tsx', '.chat.ts'],
};

const ExtArray = ExtConfig[name] || [];
const MockArray = mock ? ['.mock.ts', '.mock.tsx'] : [];
console.log(`Start up ${name}`);

function buildMock() {
  const mockFile = `./static/_share/mock/${name}.js`;
  const exist = fs.existsSync(mockFile);
  if (exist) {
    return [mockFile];
  }
  return [];
}

function getCssLoaders() {
  return ['style-loader', 'css-loader', 'postcss-loader'];
}

module.exports = {
  mode: 'development',
  entry: [`./static/${name}/index.tsx`],
  output: {
    path: path.resolve(__dirname, `static/${name}/dist`),
    filename: 'index.js',
    publicPath: `http://localhost:3001/`,
    // library: {
    //   name: "JiraVersion2",
    //   type: "umd",
    //   umdNamedDefine: true,
    // },
  },
  devServer: {
    headers: {
      'Access-Control-Allow-Origin': '*',
    },
    static: getDevServerStatic(__dirname),
    historyApiFallback: true,
    // compress: true,
    port: 3001,
    proxy: [
      { context: '/api', target: 'http://127.0.0.1:3000', changeOrigin: true },
      { context: '/auth', target: 'http://127.0.0.1:3000', changeOrigin: true },
      {
        context: '/workspace',
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    ],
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
              // 目标为现代 Chromium（ONLYOFFICE 内嵌内核）：避免 preset-env 用默认的
              // 老旧目标把 typeof 等语法转成 @babel/runtime helper 的跨模块 import，
              // 这些 import 在 ONLYOFFICE 插件沙箱(VM)里不可达，会抛
              // "_babel_runtime_helpers_*__WEBPACK_IMPORTED_MODULE_*__ is not defined"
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
          // postcss-loader + less-loader 两个 loader，所以 importLoaders 应该设置为 2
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
    // 'react-is':'ReactIs',
    // 'react-router': 'ReactRouter',
    // 'react-router-dom': 'ReactRouterDOM',
    // 'codemirror': 'CodeMirror',
    // 'highlight.js':'hljs',
    // '@fortawesome/free-solid-svg-icons':'window["free-solid-svg-icons"]',
    // 'react-marked-editor':'MarkedEditor',
    // lodash: '_',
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
      // react-dom is externalized to the UMD production build on window (React 18.2.0),
      // but the exact-match external does NOT cover 'react-dom/server'.
      // Without this alias, webpack bundles the hoisted react-dom 18.3.1 and — because
      // webpack mode:development sets NODE_ENV=development — resolves its DEV build,
      // which does `ReactSharedInternals.ReactDebugCurrentFrame.getCurrentStack`.
      // The production UMD react on the CDN strips ReactDebugCurrentFrame from its
      // shared internals, so that read throws
      // "Cannot read properties of undefined (reading 'getCurrentStack')"
      // inside renderToStaticMarkup (see lucide-to-ofv.enter.ts).
      // Alias to the 18.2.0 PRODUCTION cjs build (matches the externalized window
      // React version, and the prod build has no ReactDebugCurrentFrame dependency).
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
    }),
    new HtmlWebpackPlugin({
      filename: 'index.html',
      template: `static/${name}/index.html`,
      inject: 'body',
      scriptLoading: 'module',
    }),
    // new CopyWebpackPlugin({
    //   patterns: [
    //     {
    //       from: 'assets',
    //       to: path.resolve(__dirname, `static/${name}/dist/assets`),
    //     },
    //   ],
    // }),
    // new BundleAnalyzerPlugin(),

    // new HtmlInlineScriptPlugin(),
  ],
};
