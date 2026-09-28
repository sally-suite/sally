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
const package = require('./package.json');

const argv = minimist(process.argv.slice(2));
const name = argv.name;
const ExtConfig = {
  'sheet-chat': ['.sheet.tsx', '.sheet.ts'],
  'doc-chat': ['.doc.tsx', '.doc.ts'],
};

const ExtArray = ExtConfig[name] || [];

function getCssLoaders() {
  return ['style-loader', 'css-loader', 'postcss-loader'];
}

module.exports = {
  mode: 'production',
  entry: `./static/${name}/index.tsx`,
  output: {
    path: path.resolve(__dirname, `static/${name}/dist`),
    filename: 'index.js',
    publicPath: `http://localhost:15050/${name}/dist`,
    // library: {
    //   name: "JiraVersion2",
    //   type: "umd",
    //   umdNamedDefine: true,
    // },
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
        exclude: /(node_modules|bower_components)/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              '@babel/preset-env',
              '@babel/preset-typescript',
              '@babel/preset-react',
            ],
            plugins: ['@babel/plugin-transform-runtime'],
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
              '@babel/preset-env',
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
              limit: 999999999,
            },
          },
        ],
      },
      {
        test: /\.svg$/,exclude: /node_modules/,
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
    Tesseract: 'Tesseract',
    lunr: 'lunr',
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
      gapi: false,
    },
    alias: {
      '@api': [path.resolve(__dirname, 'static/_share/api'), path.resolve(__dirname, '../packages/chat-list/api')],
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
    new HtmlInlineScriptPlugin(),
    // new BundleAnalyzerPlugin(),
    new FileManagerPlugin({
      events: {
        onEnd: {
          copy: [
            {
              source: path.resolve(__dirname, `static/${name}/dist/index.html`),
              destination: path.resolve(__dirname, `add-on/html/${name}.html`),
            },
          ],
        },
      },
    }),
  ],
};
