/* eslint-disable no-undef */
/* eslint-disable @typescript-eslint/no-var-requires */
const webpack = require('webpack');
const path = require('path');
const minimist = require('minimist');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const FileManagerPlugin = require('filemanager-webpack-plugin');
const HtmlInlineScriptPlugin = require('html-inline-script-webpack-plugin');
const BundleAnalyzerPlugin =
  require('webpack-bundle-analyzer').BundleAnalyzerPlugin;
const ReplaceInFileWebpackPlugin = require('replace-in-file-webpack-plugin');
const { babelPresetsJs, babelPresetsTs, babelLoaderExclude } = require('../only-chat/script/babel-preset-modern');

const package = require('./package.json');
const isProd = process.env.NODE_ENV === 'production';
const publicPath = isProd ? `` : `http://localhost:3000`;
const argv = minimist(process.argv.slice(2));
const name = argv.name;
const ExtConfig = {
  'sally-chat': [
    '.desk.tsx',
    '.desk.ts',
    '.chat.tsx',
    '.chat.ts',
  ],
};

const ExtArray = ExtConfig[name] || [];

function getCssLoaders() {
  return ['style-loader', 'css-loader', 'postcss-loader'];
}

/** @file-viewer（pdfjs / maplibre）里动态 require，构建告警可忽略 */
function isFileViewerCriticalDependencyWarning(warning) {
  if (!/Critical dependency: the request of a dependency is an expression/.test(warning.message || '')) {
    return false;
  }
  const resource = warning.module?.resource || '';
  return (
    resource.includes('@file-viewer') ||
    resource.includes('pdfjs') ||
    resource.includes('maplibre-gl')
  );
}

module.exports = {
  mode: process.env.NODE_ENV,
  entry: `./static/${name}/index.tsx`,
  ignoreWarnings: [isFileViewerCriticalDependencyWarning],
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
          test: /[\\/]node_modules[\\/](mathjax-full|katex|mermaid|mathlive|temml)[\\/]/,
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
        // 其他 node_modules 公共依赖（maxSize 自动切片，提升缓存与并行下载粒度）。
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
        test: /\.m?js$/,
        exclude: babelLoaderExclude,
        use: {
          loader: 'babel-loader',
          options: {
            presets: babelPresetsJs,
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
            presets: babelPresetsTs,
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
    extensions: [...ExtArray, '.tsx', '.ts', '.js'],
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
                `../desk-chat/server/public/${package.name}/${name}/`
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
          `../desk-chat/server/public/${package.name}/${name}/`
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
