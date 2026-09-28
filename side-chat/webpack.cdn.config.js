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
const TerserPlugin = require('terser-webpack-plugin');
const tag = 'sally-assistant';
const argv = minimist(process.argv.slice(2));
const name = argv.name;
const ExtConfig = {
  'side-chat': ['.side.tsx', '.side.ts', '.doc.tsx', '.doc.ts'],
  'content-script': ['.side.tsx', '.side.ts', '.doc.tsx', '.doc.ts'],
};

const ExtArray = ExtConfig[name] || [];

function insertStyle(element) {
  function setWritelyStyle() {
    // console.log(CLIENT_NAME);
    if (CLIENT_NAME == 'content-script') {
      try {
        var root = document.getElementById(ROOT_ELEMENT_TAG).shadowRoot;
        root.appendChild(element);

        // var tags = document.getElementsByTagName(ROOT_ELEMENT_TAG);
        // if (tags.length == 0) {
        //   const root =
        //     document.head || document.getElementsByTagName('head')[0];
        //   root.appendChild(style);
        // }
      } catch (e) {
        setTimeout(() => {
          setWritelyStyle();
        }, 500);
      }
    } else {
      const root = document.head || document.getElementsByTagName('head')[0];
      root.appendChild(element);
    }
  }
  setWritelyStyle();
}

function getCssLoaders() {
  return [
    {
      loader: 'style-loader',
      options: {
        injectType: 'singletonStyleTag',
        insert: insertStyle,
      },
    },
    'css-loader',
    'postcss-loader',
  ];
}

module.exports = {
  mode: 'production',
  // mode: 'development',
  entry: `./static/${name}/index.tsx`,
  output: {
    path: path.resolve(__dirname, `static/${name}/dist`),
    // filename: 'index.js',
    filename: 'main.js',
    publicPath: `./`,
    // chunkFilename: '[id].[contenthash].js',
    assetModuleFilename: 'images/[hash][ext][query]', // 输出的图片文件名
    clean: true,
  },
  // devtool: 'cheap-module-source-map',
  optimization: {
    minimizer: [
      new TerserPlugin({
        terserOptions: {
          output: { ascii_only: true },
        },
      }),
    ],
  },
  // optimization: {
  //   splitChunks: {
  //     cacheGroups: {
  //       default: false,
  //       vendors: false,
  //     },
  //   },
  //   runtimeChunk: false,
  // },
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
              limit: 10,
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
              spriteModule: path.resolve(__dirname, 'script/sprite'),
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
    // react: 'React',
    // 'react-dom': 'ReactDOM',
    // echarts: 'echarts',
    // pdfjsLib: 'pdfjsLib',
    // Tesseract: 'Tesseract',
    // lunr: 'lunr',
    // xlsx: 'XLSX',
    echarts: 'echarts',
    pdfjsLib: 'pdfjsLib',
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
      '@codemirror/state': 'chat-list/node_modules/@codemirror/state',
      pdfjsLib: 'pdfjs-dist',
      'posthog-js': path.resolve(__dirname, 'static/_share/lib/posthog-js'),
    },
  },
  plugins: [
    new webpack.NormalModuleReplacementPlugin(/^node:/, (resource) => {
      resource.request = resource.request.replace(/^node:/, '');
    }),
    new webpack.DefinePlugin({
      VERSION: JSON.stringify(package.version),
      CLIENT_NAME: JSON.stringify(name),
      ROOT_ELEMENT_TAG: JSON.stringify(tag),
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
              destination: path.resolve(__dirname, `dist/${name}`),
            },
            {
              source: path.resolve(__dirname, `manifest.json`),
              destination: path.resolve(__dirname, `dist/manifest.json`),
            },
            {
              source: path.resolve(__dirname, `resources`),
              destination: path.resolve(__dirname, `dist/resources`),
            },
          ],
        },
      },
    }),
  ],
};
