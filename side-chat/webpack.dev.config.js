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
const FileManagerPlugin = require('filemanager-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const package = require('./package.json');
const tag = 'sally-assistant';
const argv = minimist(process.argv.slice(2));
const name = argv.name;
const mock = process.env.MOCK === 'true';

const ExtConfig = {
  'side-chat': ['.side.tsx', '.side.ts', '.doc.tsx', '.doc.ts'],
  'content-script': ['.side.tsx', '.side.ts', '.doc.tsx', '.doc.ts'],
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

function insertStyle(element) {
  function setWritelyStyle() {
    // console.log(CLIENT_NAME);
    if (CLIENT_NAME == 'content-script') {
      try {
        // var root =
        //   document.getElementsByTagName(ROOT_ELEMENT_TAG)[0].shadowRoot;
        // root.appendChild(element);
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
  mode: 'development',
  entry: [`./static/${name}/index.tsx`],
  output: {
    path: path.resolve(__dirname, `static/${name}/dist`),
    filename: 'main.js',
    publicPath: `http://localhost:9000/`,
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
    static: {
      directory: path.join(__dirname, 'static'),
    },
    historyApiFallback: true,
    // compress: true,
    port: 9000,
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
            presets: ['@babel/preset-env', '@babel/preset-react'],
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
    Tesseract: 'Tesseract',
    lunr: 'lunr',
    // xlsx: 'XLSX',
  },
  resolve: {
    mainFields: ['main', 'module'],
    extensions: [...MockArray, ...ExtArray, '.tsx', '.ts', '.js'],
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
      // '@share': path.resolve(__dirname, 'static/_share'),
      // 'chat-list': path.resolve(__dirname, '../packages/chat-list'),
      '@codemirror/state': 'chat-list/node_modules/@codemirror/state',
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
    new CopyWebpackPlugin({
      patterns: [
        {
          from: 'resources',
          to: 'resources',
        },
      ],
    }),
    new HtmlWebpackPlugin({
      filename: 'index.html',
      template: `static/${name}/index.html`,
      inject: 'body',
      scriptLoading: 'module',
    }),
    // new BundleAnalyzerPlugin(),

    // new HtmlInlineScriptPlugin(),
  ],
};
