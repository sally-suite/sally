/* eslint-disable no-undef */
/* eslint-disable @typescript-eslint/no-var-requires */
//
// ⚠️ 沙箱代码零 import 约束（重要，改动 babel 配置前先读这里）：
//
// static/_share/add-on/*.ts 会被序列化成字符串，在 ONLYOFFICE / WPS 等编辑器的
// 插件沙箱（VM/eval）里执行。沙箱解析不到 webpack 模块作用域的绑定，因此：
//
// 1. preset-env 不允许使用默认 targets（会按极老浏览器转译一切语法），
//    必须显式指定现代 Chromium 目标（targets: { chrome: '80' }），
//    否则 typeof / async-await 等语法会被转译成 @babel/runtime 的 helper，
//    并经 @babel/plugin-transform-runtime 变成跨模块 import（形如
//    _babel_runtime_helpers_typeof__WEBPACK_IMPORTED_MODULE_1__），
//    在沙箱里抛 "xxx is not defined" 且常被 try/catch 静默吞掉，极难排查。
//    真实案例：表格单元格边框/背景全部静默失效，历时多轮才定位到 _typeof helper。
//
// 2. add-on 代码里做 API 能力探测一律用真值判断（if (api.method)），
//    不要写 typeof api.method === 'function'。
//
// 3. 修改构建配置后要完整重启 dev server，不要依赖 HMR 热更新验证。
//
const webpack = require('webpack');
const path = require('path');
const minimist = require('minimist');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const FileManagerPlugin = require('filemanager-webpack-plugin');
const HtmlInlineScriptPlugin = require('html-inline-script-webpack-plugin');
const BundleAnalyzerPlugin =
  require('webpack-bundle-analyzer').BundleAnalyzerPlugin;
const ReplaceInFileWebpackPlugin = require('replace-in-file-webpack-plugin');
const { babelLoaderExclude } = require('../only-chat/script/babel-preset-modern');

const package = require('./package.json');
const isProd = process.env.NODE_ENV === 'production';
const publicPath = '';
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
    path: path.resolve(__dirname, `static/${name}/dist`),
    // filename: 'index.js',
    filename: '[name].[contenthash].js',
    publicPath: `${publicPath}/${package.name}/${name}/`,
    chunkFilename: '[id].[contenthash].js',
    assetModuleFilename: 'images/[hash][ext][query]', // 输出的图片文件名
    clean: true,
  },
  optimization: {
    minimize: true,
    splitChunks: {
      chunks: 'all',
      cacheGroups: {
        // CodeMirror 系列单独拆
        codemirror: {
          test: /[\\/]node_modules[\\/](@codemirror|codemirror)[\\/]/,
          name: 'codemirror-vendor',
          chunks: 'all',
          priority: 30,
        },
        // Math 相关依赖单独拆
        math: {
          test: /[\\/]node_modules[\\/](mathjax-full|katex|mermaid)[\\/]/,
          name: 'math-vendor',
          chunks: 'all',
          priority: 25,
        },
        // document 相关依赖单独拆
        docutil: {
          test: /[\\/]node_modules[\\/](docx|pptxgenjs|elkjs|html2canvas|mammoth|marked)[\\/]/,
          name: 'docutil-vendor',
          chunks: 'all',
          priority: 20,
        },
        // 工具类（dayjs, axios 等）
        utils: {
          test: /[\\/]node_modules[\\/](lucide-react|jszip|@emoji-mart|emoji-mart|cytoscape|lodash-es|parse5|canvg|zod|@lezer|@xmldom)[\\/]/,
          name: 'utils-vendor',
          chunks: 'all',
          priority: 10,
        },
        // 其他 node_modules 公共依赖
        commons: {
          test: /[\\/]node_modules[\\/]/,
          name: 'commons',
          chunks: 'all',
          priority: 5,
          enforce: true,
        },
      },
    },
  },
  devServer: {
    static: {
      directory: path.join(__dirname, 'static'),
    },
    // compress: true,
    port: 9000,
  },
  module: {
    rules: [
      {
        test: /\.js$/,
        include: /node_modules[\\/]@open-file-viewer[\\/]/,
        resolve: {
          fullySpecified: false,
        },
      },
      {
        test: /\.m?js$/,
        exclude: babelLoaderExclude,
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              // 显式现代 Chromium 目标，理由见文件头部「沙箱代码零 import 约束」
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
              // 显式现代 Chromium 目标，理由见文件头部「沙箱代码零 import 约束」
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
    // 'react-router': 'ReactRouter',
    // 'react-router-dom': 'ReactRouterDOM',
    // 'codemirror': 'CodeMirror',
    // 'highlight.js':'hljs',
    // '@fortawesome/free-solid-svg-icons':'window["free-solid-svg-icons"]',
    // lodash: '_',
    // 'firebase/app': 'firebaseApp',
    // 'firebase/analytics': 'firebaseAnalytics',
    // 'firebase/firestore': 'firebaseFirestore',
    // 'firebase/auth': 'firebaseAuth',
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
      '@api': [path.resolve(__dirname, 'static/_share/api'), path.resolve(__dirname, '../packages/chat-list/api')],
      '@codemirror/state': 'chat-list/node_modules/@codemirror/state',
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
    // new HtmlInlineScriptPlugin(),
    // new BundleAnalyzerPlugin(),
    new FileManagerPlugin({
      events: {
        onEnd: {
          copy: [
            {
              source: path.resolve(__dirname, `static/${name}/dist/`),
              destination: path.resolve(
                __dirname,
                `../enterprise-chat/server/public/${package.name}/${name}/`
              ),
            },
          ],
        },
      },
    }),
    new ReplaceInFileWebpackPlugin([
      {
        dir: path.resolve(
          __dirname,
          `../enterprise-chat/server/public/${package.name}/${name}/`
        ),
        files: ['index.html'],
        rules: [
          {
            search: /https:\/\/cdn[0-9]*\.sally\.bot/g,
            replace: '',
          },
        ],
      },
    ]),
  ],
};
