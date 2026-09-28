/* eslint-disable no-undef */

// const devCerts = require("office-addin-dev-certs");
const CopyWebpackPlugin = require("copy-webpack-plugin");
const FileManagerPlugin = require("filemanager-webpack-plugin");
const package = require("./package.json");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const webpack = require("webpack");
const path = require("path");
const fs = require("fs");

const urlDev = "http://localhost:3001";
const urlProd = ``; // CHANGE THIS TO YOUR PRODUCTION DEPLOYMENT LOCATION

// async function getHttpsOptions() {
//   const httpsOptions = await devCerts.getHttpsServerOptions();
//   return { ca: httpsOptions.ca, key: httpsOptions.key, cert: httpsOptions.cert };
// }

function getCssLoaders() {
  return ["style-loader", "css-loader", "postcss-loader"];
}
const isProd = process.env.NODE_ENV === "production";
const mockExts = isProd ? [] : [".mock.ts", ".mock.tsx"];
module.exports = async (env, options) => {
  const dev = options.mode === "development";
  const config = {
    devtool: isProd ? false : "source-map",
    mode: process.env.NODE_ENV,
    entry: {
      // vendor: [],
      sheetchat: ["./src/sheet-chat/index.tsx"],
      docchat: isProd ? ["./src/doc-chat/index.tsx"] : ["./src/doc-chat/local.tsx"],
    },
    output: {
      path: path.resolve(__dirname, `dist`),
      filename: "js/[name]-[hash:5].js",
      publicPath: isProd ? urlProd : urlDev,
      chunkFilename: "[id]-[contenthash].js",
      assetModuleFilename: "images/[hash][ext][query]", // 输出的图片文件名
      clean: true,
    },
    optimization: {
      minimize: true,
      splitChunks: {
        chunks: "all",
      },
    },
    externals: {
      react: "React",
      "react-dom": "ReactDOM",
      echarts: "echarts",
      pdfjsLib: "pdfjsLib",
      Tesseract: "Tesseract",
      lunr: "lunr",
    },
    resolve: {
      mainFields: ["main", "module"],
      extensions: [...mockExts, ".only.tsx", ".only.ts", ".excel.md", ".tsx", ".ts", ".js", ".md"],
      fallback: {
        os: require.resolve("os-browserify/browser"),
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
        "graceful-fs": false,
        constants: false,
        events: false,
        cluster: false,
      },
      alias: {
        "@api": [path.resolve(__dirname, "src/_share/api"), path.resolve(__dirname, "../packages/chat-list/api")],
        // '@share': path.resolve(__dirname, 'static/_share'),
        // 'chat-list': path.resolve(__dirname, '../packages/chat-list'),
      },
    },
    module: {
      rules: [
        {
          test: /\.m?js$/,
          exclude: /(node_modules|bower_components)/,
          use: {
            loader: "babel-loader",
            options: {
              presets: ["@babel/preset-env", "@babel/preset-react"],
              plugins: ["@babel/plugin-transform-runtime", "styled-jsx/babel"],
            },
          },
        },
        {
          test: /\.tsx?$/,
          exclude: /(node_modules|bower_components)/,
          use: {
            loader: "babel-loader",
            options: {
              presets: ["@babel/preset-env", "@babel/preset-typescript", "@babel/preset-react"],
              plugins: ["@babel/plugin-transform-runtime", "styled-jsx/babel"],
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
              loader: "less-loader",
              options: {
                sourceMap: true,
              },
            },
          ],
        },
        // {
        //   test: /\.html$/,
        //   exclude: /node_modules/,
        //   use: "html-loader",
        // },
        {
          test: /\.(png|jpg|jpeg|gif|ico)$/,
          type: "asset/resource",
          generator: {
            filename: "resources/[name][ext][query]",
          },
        },
        {
          test: /\.svg$/,exclude: /node_modules/,
          use: [
            {
              loader: "svg-sprite-loader",
              options: {
                symbolId: (filePath) => {
                  return `icon-${path.basename(filePath, ".svg")}`;
                },
              },
            },
            "svg-transform-loader",
            "svgo-loader",
          ],
        },
        {
          test: /\.(md|html|txt|text|xsl)$/,
          loader: "raw-loader",
          options: {},
        },
      ],
    },
    plugins: [
      new CopyWebpackPlugin({
        patterns: [
          {
            from: "resources",
            to: "resources",
          },
          {
            from: "config.json",
            to: "[name]" + "[ext]",
            transform(content) {
              if (dev) {
                return content;
              } else {
                return content.toString().replace(new RegExp(urlDev, "g"), urlProd);
              }
            },
          },
        ],
      }),
      new HtmlWebpackPlugin({
        filename: "sheetchat.html",
        template: "./src/sheet-chat/index.html",
        chunks: ["sheetchat"],
        inject: "body",
      }),
      new HtmlWebpackPlugin({
        filename: "docchat.html",
        template: "./src/doc-chat/index.html",
        chunks: ["docchat"],
        inject: "body",
      }),
      // new FileManagerPlugin({
      //   events: {
      //     onEnd: {
      //       copy: [
      //         {
      //           source: path.resolve(__dirname, `dist/`),
      //           destination: path.resolve(__dirname, `../web-chat/public/${package.name}/`),
      //         },
      //       ],
      //     },
      //   },
      // }),
    ],

    devServer: {
      static: {
        directory: path.join(__dirname, "dist"),
      },
      hot: true,
      headers: {
        "Access-Control-Allow-Origin": "*",
      },
      // server: {
      //   type: "http",
      //   options: env.WEBPACK_BUILD || options.https !== undefined ? options.https : await getHttpsOptions(),
      // },
      port: process.env.npm_package_config_dev_server_port || 3001,
    },
  };

  return config;
};
