/* eslint-disable no-undef */

const devCerts = require("office-addin-dev-certs");
const CopyWebpackPlugin = require("copy-webpack-plugin");
const FileManagerPlugin = require("filemanager-webpack-plugin");
const package = require("./package.json");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const minimist = require("minimist");

const webpack = require("webpack");
const path = require("path");
const { babelPresetsJs, babelPresetsTs, babelLoaderExclude } = require("./script/babel-preset-modern");
const fs = require("fs");

const argv = minimist(process.argv.slice(2));
const name = argv.name;

const urlDev = "https://localhost:3001/";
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
  "doc-chat": [".word.tsx", ".word.ts", ".doc.tsx", ".doc.ts", ".office.ts", ".office.tsx"],
  "slide-chat": [".ppt.tsx", ".ppt.ts", ".slide.tsx", ".slide.ts", ".office.ts", ".office.tsx"],
};

const SupportConfig = {
  "sheet-chat": "cell",
  "doc-chat": "word",
  "slide-chat": "slide",
};

const ExtArray = ExtConfig[name] || [];

const SubPages = {
  "sheet-chat": [],
  "doc-chat": ["alert", "collab"],
  "slide-chat": [],
};

const subPages = SubPages[name] || [];
const entry = {
  [name]: ["core-js/stable", "regenerator-runtime/runtime", `./src/${name}/index.tsx`],
};

subPages.forEach((subPage) => {
  entry[subPage] = ["core-js/stable", "regenerator-runtime/runtime", `./src/${name}/${subPage}.tsx`];
});

module.exports = async (env, options) => {
  const isProd = options.mode === "production";
  // 生产环境下移除 console.*（保留 error / warn，如需全部移除可去掉 exclude）
  const babelPlugins = ["@babel/plugin-transform-runtime", "styled-jsx/babel"];
  // if (isProd) {
  //   babelPlugins.push(["babel-plugin-transform-remove-console", { exclude: ["error", "warn"] }]);
  // }
  const config = {
    devtool: false,
    mode: options.mode || "production",
    entry,
    output: {
      path: path.resolve(__dirname, `dist/${name}`),
      filename: "scripts/[name].[contenthash].js",
      publicPath: isProd ? publicPath : urlDev,
      chunkFilename: "scripts/[name].[contenthash].js",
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
      extensions: [
        ".enter.tsx",
        ".enter.ts",
        ".only.tsx",
        ".only.ts",
        ...ExtArray,
        ".tsx",
        ".ts",
        ".js",
        ".md",
      ],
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
        // react-router-dom 在 only-chat 与 chat-list 各有一份物理副本（6.16.0 / 6.22.3）。
        // collab.tsx 直接 import 时与 chat-list 组件链内部 import 解析到不同副本，
        // Router Context 不互通导致 UNSAFE_invariant 崩溃。统一指向 chat-list 的一份。
        "react-router-dom": path.resolve(__dirname, "../packages/chat-list/node_modules/react-router-dom"),
        "react-router": path.resolve(__dirname, "../packages/chat-list/node_modules/react-router"),
        // '@share': path.resolve(__dirname, 'static/_share'),
        // 'chat-list': path.resolve(__dirname, '../packages/chat-list'),
        "@codemirror/state": "chat-list/node_modules/@codemirror/state",
      },
    },
    module: {
      rules: [
        {
          test: /\.m?js$/,
          exclude: babelLoaderExclude,
          use: {
            loader: "babel-loader",
            options: {
              presets: babelPresetsJs,
              plugins: babelPlugins,
            },
          },
        },
        {
          test: /\.tsx?$/,
          exclude: babelLoaderExclude,
          use: {
            loader: "babel-loader",
            options: {
              presets: babelPresetsTs,
              plugins: babelPlugins,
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
            filename: "resources/icons/[name][ext][query]", // 相对 dist/${name}，随插件一起打包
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
      new CopyWebpackPlugin({
        patterns: [
          {
            from: "resources",
            to: `resources`,
          },
          {
            from: "translations",
            to: `translations`,
          },
          {
            from: "config.json",
            to: `[name][ext]`,
            transform(content) {
              let config = content.toString();
              config = config.replace("{support}", SupportConfig[name] || "");
              return config;
            },
          },
        ],
      }),
      ...[{ pageName: name, subPage: null }, ...subPages.map((subPage) => ({ pageName: subPage, subPage }))].map(
        ({ pageName, subPage }) => {
          // const pageTemplate = path.resolve(__dirname, `src/${name}/index.html`);

          return new HtmlWebpackPlugin({
            filename: subPage ? `${subPage}.html` : "index.html",
            // template: pageTemplate,
            template: subPage ? `src/${name}/${subPage}.html` :`src/${name}/index.html`,
            chunks: [pageName],
            publicPath: isProd ? "" : urlDev,
            hash: true,
            inject: "body",
          });
        }
      ),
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
    ],
  };

  return config;
};
