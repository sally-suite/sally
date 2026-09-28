const devCerts = require("office-addin-dev-certs");
const CopyWebpackPlugin = require("copy-webpack-plugin");
const CustomFunctionsMetadataPlugin = require("custom-functions-metadata-plugin");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const FileManagerPlugin = require("filemanager-webpack-plugin");
const ReplaceInFileWebpackPlugin = require("replace-in-file-webpack-plugin");
const webpack = require("webpack");

const path = require("path");
const package = require("./package.json");

const urlDev = "https://localhost:3001/";
const urlProd = `/${package.name}/`; // CHANGE THIS TO YOUR PRODUCTION DEPLOYMENT LOCATION

const ExtArray = [
  ".formula.tsx",
  ".formula.ts",
  ".excel.tsx",
  ".excel.ts",
  ".sheet.tsx",
  ".sheet.ts",
  ".office.ts",
  ".office.tsx",
];
/* global require, module, process, __dirname */

async function getHttpsOptions() {
  const httpsOptions = await devCerts.getHttpsServerOptions();
  return { ca: httpsOptions.ca, key: httpsOptions.key, cert: httpsOptions.cert };
}

function getCssLoaders() {
  return ["style-loader", "css-loader", "postcss-loader"];
}

module.exports = async (env, options) => {
  const dev = options.mode === "development";
  const config = {
    devtool: false,
    entry: {
      polyfill: ["core-js/stable", "regenerator-runtime/runtime"],
      taskpane: ["./src/taskpane/index.ts"],
      commands: "./src/commands/commands.ts",
      functions: "./src/functions/functions.ts",
    },
    output: {
      path: path.resolve(__dirname, `dist`),
      filename: "[name].js",
      publicPath: dev ? urlDev : urlProd,
      clean: true,
    },
    externals: {
      react: "React",
      "react-dom": "ReactDOM",
      echarts: "echarts",
      pdfjsLib: "pdfjsLib",
      Tesseract: "Tesseract",
      lunr: "lunr",
      xlsx: "XLSX",
    },
    resolve: {
      mainFields: ["main", "module"],
      extensions: [...ExtArray, ".tsx", ".ts", ".js", ".md"],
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
        gapi: false,
      },
      alias: {
        "@api": [path.resolve(__dirname, "src/_share/api"), path.resolve(__dirname, "../packages/chat-list/api")],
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
            filename: "assets/[name][ext][query]",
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
      new webpack.NormalModuleReplacementPlugin(/^node:/, (resource) => {
        resource.request = resource.request.replace(/^node:/, "");
      }),
      new CustomFunctionsMetadataPlugin({
        output: "functions.json",
        input: "./src/functions/functions.ts",
      }),
      new HtmlWebpackPlugin({
        filename: "functions.html",
        template: "./src/functions/functions.html",
        chunks: ["polyfill", "functions"],
      }),
      new HtmlWebpackPlugin({
        filename: "taskpane.html",
        template: "./src/taskpane/index.html",
        chunks: ["polyfill", "taskpane"],
      }),
      new CopyWebpackPlugin({
        patterns: [
          {
            from: "assets",
            to: "assets",
          },
          {
            from: "manifest*.xml",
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
        filename: "commands.html",
        template: "./src/commands/commands.html",
        chunks: ["polyfill", "commands"],
      }),
      new FileManagerPlugin({
        events: {
          onEnd: {
            copy: [
              {
                source: path.resolve(__dirname, `dist/`),
                destination: path.resolve(__dirname, `../desk-chat/server/public/${package.name}/`),
              },
            ],
          },
        },
      }),
      new ReplaceInFileWebpackPlugin([
        {
          dir: path.resolve(__dirname, `../desk-chat/server/public/${package.name}/`),
          files: ["functions.html", "taskpane.html"],
          rules: [
            {
              search: /https:\/\/cdn[0-9]*\.sally\.bot/g,
              replace: "",
            },
          ],
        },
      ]),
    ],
  };

  return config;
};
