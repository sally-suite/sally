/* eslint-disable no-undef */
/* eslint-disable @typescript-eslint/no-var-requires */
//
// 移动端（Capacitor WebView）生产构建配置。
// 由 webpack.enter.config.js 复制而来，仅改四处，其余保持一致：
//
// 1. resolve.extensions 把 `.mobile.*` 插在 `.enter.*` **之前**，
//    这样 `config/site`、`service/backend-scope` 等才会命中移动端变体；
//    `.desk.*` 链必须原样保留 —— 企业端构建里 `utils/request` 实际命中的
//    就是 `request.desk.ts`，删掉它等于换了一套请求层。
//    顺序写反不会报错，只会静默退回 enter 行为，改动后务必核对产物。
//
// 2. output 直接投到 `mobile-app/www`（Capacitor webDir），publicPath 用 'auto'：
//    打包后页面运行在 capacitor://localhost 或本地 file/http 下，
//    没有enter 那种 `/sally-chat/sally-chat/` 固定挂载前缀。
//
// 3. DefinePlugin 注入 `__MOBILE_API_BASE__`（默认企业地址），
//    供 site.mobile.ts 在没有激活 Profile 时兜底。
//    运行期一旦用户添加/切换 Profile，就以 localStorage 里的激活地址为准，
//    因此这里只需要一个能登录进首屏的默认值。
//
// 4. HTML 模板换成 index.mobile.html —— 里面的 UMD 依赖全部改成相对根路径
//    `/lib/...`，由 build-mobile.mjs 把 lib 拷进 www，避免 CDN 依赖。
//
// ⚠️ 同 enter 配置：babel 必须显式 targets:{chrome:'80'}，
//    改构建配置后要完整重启 dev server，不要依赖 HMR 验证。
//
const webpack = require('webpack');
const path = require('path');
const minimist = require('minimist');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const { babelLoaderExclude } = require('../only-chat/script/babel-preset-modern');

const package = require('./package.json');
// 默认企业地址：构建期可覆盖，例如 MOBILE_API_BASE=https://chat.example.com
const mobileApiBase = process.env.MOBILE_API_BASE || 'http://localhost:3000';
const argv = minimist(process.argv.slice(2));
const name = argv.name;
const ExtConfig = {
  'sally-chat': ['.chat.tsx', '.chat.ts'],
};

const ExtArray = ExtConfig[name] || [];

function getCssLoaders() {
  return ['style-loader', 'css-loader', 'postcss-loader'];
}

module.exports = {
  mode: process.env.NODE_ENV,
  entry: `./static/${name}/index.tsx`,
  output: {
    path: path.resolve(__dirname, '../mobile-app/www'),
    filename: '[name].[contenthash].js',
    publicPath: 'auto',
    chunkFilename: '[id].[contenthash].js',
    assetModuleFilename: 'images/[hash][ext][query]',
    clean: true,
  },
  optimization: {
    minimize: true,
    splitChunks: {
      chunks: 'all',
      cacheGroups: {
        codemirror: {
          test: /[\\/]node_modules[\\/](@codemirror|codemirror)[\\/]/,
          name: 'codemirror-vendor',
          chunks: 'all',
          priority: 30,
        },
        math: {
          test: /[\\/]node_modules[\\/](mathjax-full|katex|mermaid|mathlive|temml)[\\/]/,
          name: 'math-vendor',
          chunks: 'all',
          priority: 25,
        },
        docutil: {
          test: /[\\/]node_modules[\\/](docx|pptxgenjs|elkjs|html2canvas|mammoth|marked)[\\/]/,
          name: 'docutil-vendor',
          chunks: 'all',
          priority: 20,
        },
        utils: {
          test: /[\\/]node_modules[\\/](lucide-react|jszip|@emoji-mart|emoji-mart|cytoscape|lodash-es|parse5|canvg|zod|@lezer|@xmldom)[\\/]/,
          name: 'utils-vendor',
          chunks: 'all',
          priority: 10,
        },
        // 不设固定 name：chunks:'all' + 固定 name 会把懒加载模块
        // （@file-viewer/three 等）并入同名初始 chunk，导致首屏全量下载。
        commons: {
          test: /[\\/]node_modules[\\/]/,
          chunks: 'all',
          priority: 5,
          maxSize: 2_000_000,
        },
      },
    },
  },
  module: {
    rules: [
      {
        test: /\.m?js$/,
        exclude: babelLoaderExclude,
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              ['@babel/preset-env', { targets: { chrome: '80' } }],
              '@babel/preset-typescript',
              '@babel/preset-react',
            ],
            plugins: ['@babel/plugin-transform-runtime'],
          },
        },
      },
      {
        test: /\.tsx?$/,
        exclude: babelLoaderExclude,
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
              sourceMap: false,
            },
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
              limit: 10,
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
    mainFields: ['module', 'main'],
    extensions: [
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
