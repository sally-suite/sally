/* eslint-disable no-undef */

// const devCerts = require("office-addin-dev-certs");
const CopyWebpackPlugin = require("copy-webpack-plugin");
const FileManagerPlugin = require("filemanager-webpack-plugin");
const package = require("./package.json");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const minimist = require("minimist");

const webpack = require("webpack");
const path = require("path");
const fs = require("fs");

const argv = minimist(process.argv.slice(2));
const name = argv.name;
const PORT = process.env.PORT || 3002;

// Shared vendor DLL (built by webpack.dll.config.js, also rebuilt by
// script/build-enter.mjs). When the manifest exists, dev/mock builds reference
// DLL modules instead of re-bundling node_modules, and the emitted HTML loads
// the DLL file. Rebuild it with `npm run build:dll` after changing
// dependencies; when absent, builds fall back to bundling vendors normally.
const dllDir = path.resolve(__dirname, "dist/dll");
const dllManifestPath = path.resolve(dllDir, "vendor-manifest.json");
const hasDll = fs.existsSync(dllManifestPath);
const dllFile = hasDll
  ? fs.readdirSync(dllDir).find((f) => /^vendor\..*\.dll\.js$/.test(f))
  : null;

// Injects the DLL <script> tag before the entry chunk tags (all deferred, so
// execution order is preserved). The dev server serves dist/ at the origin
// root, so the DLL URL is /dll/<file>.
function DllHtmlScriptPlugin(dllFile) {
  this.dllFile = dllFile;
}
DllHtmlScriptPlugin.prototype.apply = function (compiler) {
  const dllFile = this.dllFile;
  compiler.hooks.compilation.tap("DllHtmlScriptPlugin", (compilation) => {
    HtmlWebpackPlugin.getHooks(compilation).alterAssetTagGroups.tap(
      "DllHtmlScriptPlugin",
      (data) => {
        if (!dllFile) return data;
        data.bodyTags.unshift({
          tagName: "script",
          voidTag: false,
          meta: { plugin: "DllHtmlScriptPlugin" },
          attributes: { defer: true, src: `/dll/${dllFile}` },
        });
        return data;
      }
    );
  });
};

const urlDev = "http://localhost:" + PORT + "/";
const urlProd = `https://www.sally.bot/${package.name}/${name}/`; // CHANGE THIS TO YOUR PRODUCTION DEPLOYMENT LOCATION

// async function getHttpsOptions() {
//   const httpsOptions = await devCerts.getHttpsServerOptions();
//   return { ca: httpsOptions.ca, key: httpsOptions.key, cert: httpsOptions.cert };
// }

function getCssLoaders() {
  return ["style-loader", "css-loader", "postcss-loader"];
}
const isProd = process.env.NODE_ENV === "production";

const ExtConfig = {
  "sheet-chat": [".excel.tsx", ".excel.ts", ".sheet.tsx", ".sheet.ts"],
  python: [".excel.tsx", ".excel.ts", ".sheet.tsx", ".sheet.ts"],
  "python-slide": [".ppt.tsx", ".ppt.ts", ".slide.tsx", ".slide.ts"],
  vba: [".excel.tsx", ".excel.ts", ".sheet.tsx", ".sheet.ts"],
  "doc-chat": [".word.tsx", ".word.ts", ".doc.tsx", ".doc.ts"],
  "slide-chat": [".ppt.tsx", ".ppt.ts", ".slide.tsx", ".slide.ts"],
  "generate-slides": [".ppt.tsx", ".ppt.ts", ".slide.tsx", ".slide.ts"],
  jupyter: [".excel.tsx", ".excel.ts", ".sheet.tsx", ".sheet.ts"],
  references: [".word.tsx", ".word.ts", ".doc.tsx", ".doc.ts"],
  latex: [".word.tsx", ".word.ts", ".doc.tsx", ".doc.ts"],
};

const mockExts = isProd ? [] : [".mock.ts", ".mock.tsx"];
const ExtArray = ExtConfig[name] || [];

module.exports = async (env, options) => {
  console.log(options);
  const dev = options.mode === "development";
  const config = {
    devtool: "source-map",
    mode: "development",
    entry: {
      polyfill: ["core-js/stable", "regenerator-runtime/runtime"],
      [name]: `./src/${name}/index.tsx`,
    },
    output: {
      path: path.resolve(__dirname, `dist/${name}`),
      filename: "[name].js",
      publicPath: dev ? urlDev : urlProd,
      chunkFilename: "[name].[contenthash].js",
      assetModuleFilename: "images/[hash][ext][query]", // 输出的图片文件名
      clean: true,
    },
    optimization: {
      minimize: true,
      splitChunks: false,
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
        ...mockExts,
        ".enter.tsx",
        ".enter.ts",
        ".desk.tsx",
        ".desk.ts",
        ".wps.ts",
        ".wps.tsx",
        ...ExtArray,
        ".zh.tsx",
        ".zh.ts",
        // ".excel.tsx",
        // ".excel.ts",
        // ".word.tsx",
        // ".word.ts",
        // ".ppt.ts",
        // ".ppt.tsx",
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
      new CopyWebpackPlugin({
        patterns: [
          {
            from: "public",
            to: "assets",
          },
          {
            from: "manifest*.xml",
            to: "[name]" + "[ext]",
            transform(content) {
              if (dev) {
                return content.toString().replace(new RegExp(urlDev, "g"), "https://localhost/");
              } else {
                return content.toString().replace(new RegExp(urlDev, "g"), urlProd);
              }
            },
          },
        ],
      }),
      new HtmlWebpackPlugin({
        filename: `${name}/index.html`,
        template: `src/${name}/index.html`,
        chunks: ["polyfill", name],
        hash: true,
        inject: "body",
      }),
      ...(hasDll
        ? [new webpack.DllReferencePlugin({ context: __dirname, manifest: dllManifestPath })]
        : []),
      ...(hasDll && dllFile ? [new DllHtmlScriptPlugin(dllFile)] : []),
    ],
    devServer: {
      static: {
        directory: path.join(__dirname, `dist`),
      },
      hot: true,
      headers: {
        "Access-Control-Allow-Origin": "*",
      },
      // server: {
      //   type: "https",
      //   options: env.WEBPACK_BUILD || options.https !== undefined ? options.https : await getHttpsOptions(),
      // },
      port: PORT,
      // proxy: {
      //   "/api": {
      //     target: "http://127.0.0.1:3000/", // 目标服务器地址
      //     // pathRewrite: { "^/api": "" }, // 重写路径，将请求中的 '/api' 替换为空字符串
      //     changeOrigin: true, // 是否改变源地址
      //     secure: false, // 是否接受 https 请求，如果后端是 https，需要配置为 true
      //   },
      // },
    },
  };

  return config;
};
