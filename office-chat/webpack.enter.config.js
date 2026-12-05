/* eslint-disable no-undef */

const devCerts = require("office-addin-dev-certs");
const CopyWebpackPlugin = require("copy-webpack-plugin");
const FileManagerPlugin = require("filemanager-webpack-plugin");
const package = require("./package.json");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const CustomFunctionsMetadataPlugin = require("custom-functions-metadata-plugin");
const ReplaceInFileWebpackPlugin = require("replace-in-file-webpack-plugin");

const minimist = require("minimist");

const webpack = require("webpack");
const path = require("path");
const fs = require("fs");

const argv = minimist(process.argv.slice(2));
const name = argv.name;

const urlDev = "https://localhost:3001/";
const urlProd = `{DOMAIN_NAME}/${package.name}/`; // CHANGE THIS TO YOUR PRODUCTION DEPLOYMENT LOCATION
const publicPath = ``; // CHANGE THIS TO YOUR PRODUCTION DEPLOYMENT LOCATION

async function getHttpsOptions() {
  const httpsOptions = await devCerts.getHttpsServerOptions();
  return { ca: httpsOptions.ca, key: httpsOptions.key, cert: httpsOptions.cert };
}

function getCssLoaders() {
  return ["style-loader", "css-loader", "postcss-loader"];
}
// const isProd = process.env.NODE_ENV === "production";

const ExtConfig = {
  "sheet-chat": [".excel.tsx", ".excel.ts", ".sheet.tsx", ".sheet.ts", ".office.ts", ".office.tsx"],
  python: [".excel.tsx", ".excel.ts", ".sheet.tsx", ".sheet.ts", ".office.ts", ".office.tsx"],
  "python-slide": [".ppt.tsx", ".ppt.ts", ".slide.tsx", ".slide.ts"],
  vba: [".excel.tsx", ".excel.ts", ".sheet.tsx", ".sheet.ts", ".office.ts", ".office.tsx"],
  "doc-chat": [".word.tsx", ".word.ts", ".doc.tsx", ".doc.ts", ".office.ts", ".office.tsx"],
  "slide-chat": [".ppt.tsx", ".ppt.ts", ".slide.tsx", ".slide.ts", ".office.ts", ".office.tsx"],
  "generate-slides": [".ppt.tsx", ".ppt.ts", ".slide.tsx", ".slide.ts", ".office.ts", ".office.tsx"],
  jupyter: [".excel.tsx", ".excel.ts", ".sheet.tsx", ".sheet.ts", ".office.ts", ".office.tsx"],
  references: [".word.tsx", ".word.ts", ".doc.tsx", ".doc.ts", ".office.ts", ".office.tsx"],
  latex: [".word.tsx", ".word.ts", ".doc.tsx", ".doc.ts", ".office.ts", ".office.tsx"],
  "ai-format": [".word.tsx", ".word.ts", ".doc.tsx", ".doc.ts", ".office.ts", ".office.tsx"],
};

const ExtArray = ExtConfig[name] || [];

module.exports = async (env, options) => {
  const isProd = options.mode === "production";
  const config = {
    devtool: false,
    mode: options.mode || "production",
    entry: {
      // polyfill: ["core-js/stable", "regenerator-runtime/runtime"],
      // [name]: `./src/${name}/index.tsx`,
      [name]: ["core-js/stable", "regenerator-runtime/runtime", `./src/${name}/index.tsx`],
    },
    output: {
      path: path.resolve(__dirname, `dist/${name}`),
      filename: "[name].[contenthash].js",
      publicPath: isProd ? publicPath : urlDev,
      chunkFilename: "[name].[contenthash].js",
      assetModuleFilename: "images/[hash][ext][query]", // 输出的图片文件名
      clean: true,
    },
    optimization: {
      usedExports: true,
      minimize: true,
      splitChunks:
        name === "functions"
          ? false
          : {
              chunks: "all",
              cacheGroups: {
                // CodeMirror 系列单独拆
                codemirror: {
                  test: /[\\/]node_modules[\\/](@codemirror|codemirror)[\\/]/,
                  name: "codemirror-vendor",
                  chunks: "all",
                  priority: 30,
                },
                // Math 相关依赖单独拆
                math: {
                  test: /[\\/]node_modules[\\/](mathjax-full|katex|mermaid)[\\/]/,
                  name: "math-vendor",
                  chunks: "all",
                  priority: 25,
                },
                // document 相关依赖单独拆
                docutil: {
                  test: /[\\/]node_modules[\\/](docx|pptxgenjs|elkjs|html2canvas|mammoth|marked)[\\/]/,
                  name: "docutil-vendor",
                  chunks: "all",
                  priority: 20,
                },
                // 工具类（dayjs, axios 等）
                utils: {
                  test: /[\\/]node_modules[\\/](lucide-react|jszip|@emoji-mart|emoji-mart|cytoscape|lodash-es|parse5|canvg|zod|@lezer|@xmldom)[\\/]/,
                  name: "utils-vendor",
                  chunks: "all",
                  priority: 10,
                },
                // 其他 node_modules 公共依赖
                commons: {
                  test: /[\\/]node_modules[\\/]/,
                  name: "commons",
                  chunks: "all",
                  priority: 5,
                  enforce: true,
                },
              },
            },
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
      extensions: [".enter.tsx", ".enter.ts", ...ExtArray, ".tsx", ".ts", ".js", ".md"],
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
        // '@share': path.resolve(__dirname, 'static/_share'),
        // 'chat-list': path.resolve(__dirname, '../packages/chat-list'),
        "@codemirror/state": "chat-list/node_modules/@codemirror/state",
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
            filename: "../assets/[name][ext][query]",
          },
        },
        {
          test: /\.svg$/,
          exclude: /node_modules/,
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
        input: "./src/functions/index.tsx",
      }),
      new CopyWebpackPlugin({
        patterns: [
          {
            from: path.resolve(__dirname, "assets"),
            to: path.resolve(__dirname, "dist/assets"),
          },
          {
            from: "manifest.xml",
            to: path.resolve(__dirname, "dist/[name]" + "[ext]"),
            transform(content) {
              if (isProd) {
                return content.toString().replace(new RegExp(urlDev, "g"), urlProd);
              } else {
                return content;
              }
            },
          },
        ],
      }),
      new HtmlWebpackPlugin({
        filename: `index.html`,
        template: `src/${name}/index.html`,
        chunks: [name],
        hash: true,
        inject: "body",
      }),
      new FileManagerPlugin({
        events: {
          onEnd: {
            copy: [
              {
                source: path.resolve(__dirname, `dist/${name}/`),
                destination: path.resolve(__dirname, `../enterprise-chat/server/public/${package.name}/${name}/`),
              },
                {
                  source: path.resolve(__dirname, `dist/assets/`),
                  destination: path.resolve(__dirname, `../enterprise-chat/server/public/${package.name}/assets/`),
                },
            ],
          },
        },
      }),
      new ReplaceInFileWebpackPlugin([
        {
          dir: path.resolve(__dirname, `../enterprise-chat/server/public/${package.name}/${name}/`),
          files: ["index.html"],
          rules: [
            {
              search: /https:\/\/cdn[0-9]*\.sally\.bot/g,
              replace: "",
            },
            {
              search: /https:\/\/appsforoffice\.microsoft\.com\/lib\/1.1\/hosted\/office\.js/g,
              replace: "/lib/office/office.js",
            },
          ],
        },
      ]),
    ],
  };

  return config;
};
