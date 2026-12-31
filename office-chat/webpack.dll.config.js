/* eslint-disable no-undef */
const webpack = require("webpack");
const path = require("path");
const fs = require("fs");
const TerserPlugin = require("terser-webpack-plugin");
const package = require("./package.json");

// Build a shared vendor DLL: all node_modules deps commonly used by the
// desk entries are bundled once into dist/dll/vendor.dll.js. Each entry
// build references it via DllReferencePlugin instead of bundling its own
// copy, and the served HTML loads the DLL file once (shared browser cache).
//
// Notes:
// - Deps marked as CDN externals in webpack.desk.config.js must stay out.
// - Tree-shaken / subpath-imported libs are excluded: the DLL bundles
//   package mains without tree-shaking, which would bloat the DLL.
// - The same package may be installed in up to three locations
//   (office-chat/node_modules, the workspace root node_modules, and
//   packages/chat-list/node_modules) with different versions, and entry
//   code imports different copies depending on the importing file. The
//   DLL records modules by resolved path, so EVERY installed variant is
//   added to the DLL entry to make DllReferencePlugin intercept them all.
// - Modules missing from the DLL manifest fall back to per-entry bundling,
//   so an incomplete list is safe (only less size win).
const dllPackages = [
  "@antv/infographic",
  "@antv/layout",
  "@chatui/core",
  "@codemirror/autocomplete",
  "@codemirror/commands",
  "@codemirror/lang-css",
  "@codemirror/lang-html",
  "@codemirror/lang-javascript",
  "@codemirror/lang-markdown",
  "@codemirror/lang-python",
  "@codemirror/language",
  "@codemirror/lint",
  "@codemirror/search",
  "@codemirror/state",
  "@codemirror/theme-one-dark",
  "@codemirror/view",
  "@emoji-mart/data",
  "@emoji-mart/react",
  "@floating-ui/dom",
  "@hookform/resolvers",
  "@lezer/common",
  "@maxgraph/core",
  "@radix-ui/react-alert-dialog",
  "@radix-ui/react-checkbox",
  "@radix-ui/react-dialog",
  "@radix-ui/react-dropdown-menu",
  "@radix-ui/react-label",
  "@radix-ui/react-menu",
  "@radix-ui/react-popover",
  "@radix-ui/react-popper",
  "@radix-ui/react-presence",
  "@radix-ui/react-primitive",
  "@radix-ui/react-radio-group",
  "@radix-ui/react-scroll-area",
  "@radix-ui/react-select",
  "@radix-ui/react-slider",
  "@radix-ui/react-slot",
  "@radix-ui/react-switch",
  "@radix-ui/react-tabs",
  "@radix-ui/react-toast",
  "@radix-ui/react-toggle",
  "@radix-ui/react-toggle-group",
  "@radix-ui/react-tooltip",
  "@uiw/codemirror-theme-github",
  "@uiw/react-codemirror",
  "@ungap/structured-clone",
  "@xmldom/xmldom",
  "ajv",
  "canvg",
  "class-variance-authority",
  "clsx",
  "core-js",
  "culori",
  "cytoscape",
  "cytoscape-fcose",
  "d3",
  "d3-array",
  "d3-hierarchy",
  "d3-interpolate",
  "d3-quadtree",
  "d3-scale-chromatic",
  "d3-selection",
  "d3-time-format",
  "d3-transition",
  "date-fns",
  "dagre-d3-es",
  "default-user-agent",
  "dnd-core",
  "docx",
  "emoji-mart",
  "entities",
  "es-toolkit",
  "hast-util-raw",
  "hast-util-to-html",
  "hast-util-to-parse5",
  "hast-util-to-text",
  "hastscript",
  "html2canvas",
  "i18next",
  "i18next-browser-languagedetector",
  "idb",
  "image-size",
  "jszip",
  "jwt-decode",
  "katex",
  "khroma",
  "localforage",
  "lodash-es",
  "lucide-react",
  "markdown-it",
  "markdown-it-katex",
  "markdown-it-texmath",
  "marked",
  "match-sorter",
  "mathjax-full",
  "mathml-to-latex",
  "mathml2omml",
  "mdast-util-gfm-autolink-literal",
  "mdast-util-gfm-footnote",
  "mdast-util-gfm-task-list-item",
  "mdast-util-to-hast",
  "mermaid",
  "micromark",
  "micromark-extension-gfm-table",
  "micromark-util-character",
  "mhchemparser",
  "node-fetch",
  "openai-streaming-hooks",
  "parse5",
  "pako",
  "pdfjs-dist",
  "pptxgenjs",
  "property-information",
  "react-audio-visualize",
  "react-dnd",
  "react-dnd-html5-backend",
  "react-dropzone",
  "react-error-boundary",
  "react-hook-form",
  "react-i18next",
  "react-image-crop",
  "react-markdown",
  "react-router-dom",
  "regenerator-runtime",
  "rehype-katex",
  "rehype-mathjax",
  "rehype-raw",
  "rehype-stringify",
  "remark-gfm",
  "remark-math",
  "remark-parse",
  "remark-rehype",
  "remark-stringify",
  "sort-by",
  "stringify-entities",
  "styled-jsx",
  "tailwind-merge",
  "temml",
  "unified",
  "unist-util-visit",
  "vfile-message",
  "xpath",
  "zod",
  "zustand",
];

// Packages installed in multiple locations resolve differently per
// importing file: code under packages/chat-list resolves from the
// workspace root / chat-list node_modules, code under office-chat/src
// resolves from office-chat/node_modules. Include every installed tree.
//
// IMPORTANT: entry requests must be FILE paths computed from the package
// `exports`/`module`/`main` fields, not bare package names or package
// directories. Apps import packages as bare specifiers, which webpack
// resolves through the `exports` field (usually the ESM build), while
// directory requests fall back to `main` (usually the CJS build) — the
// flavors must match or DllReferencePlugin will not intercept them.
const dllTrees = [
  "../packages/chat-list/node_modules/",
  "../node_modules/",
  "./node_modules/",
];

function packageEntryFile(pkgDir) {
  try {
    const pj = JSON.parse(fs.readFileSync(path.join(pkgDir, "package.json"), "utf8"));
    const candidates = [];
    // Webpack treats a top-level condition map (no "." key) as the "."
    // target too, and nested condition objects resolve to their "default"
    // — mirror both so the DLL flavor matches what entries bundle.
    let dot = null;
    if (pj.exports && typeof pj.exports === "object" && !Array.isArray(pj.exports)) {
      if (pj.exports["."] !== undefined) {
        dot = pj.exports["."];
      } else if (["import", "module", "default", "require"].some((k) => typeof pj.exports[k] === "string")) {
        dot = pj.exports;
      }
    }
    if (typeof dot === "string") {
      candidates.push(dot);
    } else if (dot) {
      for (const c of ["import", "module", "default", "require"]) {
        const v = dot[c];
        if (typeof v === "string") candidates.push(v);
        else if (v && typeof v === "object" && typeof v.default === "string") candidates.push(v.default);
      }
    }
    // Mirror webpack's aliasFields (browser) remap: some packages swap
    // their entry for a browser build via the browser field (e.g. jszip).
    if (pj.browser && typeof pj.browser === "object" && !Array.isArray(pj.browser)) {
      for (const c of [pj.main, pj.module]) {
        if (typeof c === "string" && typeof pj.browser[c] === "string") {
          candidates.push(pj.browser[c]);
        }
      }
    }
    // webpack resolves bare imports with mainFields ["main", "module"],
    // so prefer main (usually CJS) to keep the DLL flavor identical to
    // what entry builds actually bundle.
    if (pj.main) candidates.push(pj.main);
    if (pj.module) candidates.push(pj.module);
    candidates.push("index.js");
    for (const c of candidates) {
      // Some packages declare extension-less mains (e.g. jszip's
      // "main": "./lib/index"), so probe common JS extensions too.
      for (const f of [path.join(pkgDir, c), path.join(pkgDir, c + ".js"), path.join(pkgDir, c + ".mjs")]) {
        if (fs.existsSync(f)) return f;
      }
    }
  } catch (e) {
    // fall through to the package directory
  }
  return pkgDir;
}

function toRequest(absFile) {
  const rel = path.relative(__dirname, absFile);
  return rel.startsWith(".") ? rel : "./" + rel;
}

const dllEntryModules = [];
const seenFiles = new Set();
for (const p of dllPackages) {
  const inChatList = fs.existsSync(path.resolve(__dirname, dllTrees[0], p));
  const inRoot = fs.existsSync(path.resolve(__dirname, dllTrees[1], p));
  const inOffice = fs.existsSync(path.resolve(__dirname, dllTrees[2], p));
  // office-chat/node_modules copy: only needed when the package is only
  // installed there, or when office-chat/src code imports it directly
  // (bare imports from src resolve to the office-chat copy).
  const officeSrcImports = ["katex", "markdown-it", "marked", "core-js"];
  const wantOffice = inOffice && (officeSrcImports.includes(p) || (!inChatList && !inRoot));
  const selectedTrees = [
    inChatList && dllTrees[0],
    inRoot && dllTrees[1],
    wantOffice && dllTrees[2],
  ].filter(Boolean);
  for (const tree of selectedTrees) {
    const f = packageEntryFile(path.resolve(__dirname, tree, p));
    if (seenFiles.has(f)) continue;
    seenFiles.add(f);
    dllEntryModules.push(toRequest(f));
  }
}

// App-specific builds that are not reachable from the package mains:
// pdf.js legacy build + worker (imported by path in app code) and the
// full mathjax js tree (chat-list imports js/* submodules directly,
// while the package main only covers the components build).
const dllExtraFiles = [
  "../node_modules/pdfjs-dist/legacy/build/pdf.mjs",
  "../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
  "../packages/chat-list/node_modules/mathjax-full/js/mathjax.js",
]
  .map((f) => path.resolve(__dirname, f))
  .filter((f) => fs.existsSync(f))
  .map(toRequest);
dllEntryModules.push(...dllExtraFiles);

module.exports = (env, options) => {
  const config = {
    mode: options.mode || "production",
    devtool: false,
    entry: {
      vendor: dllEntryModules,
    },
    output: {
      path: path.resolve(__dirname, "dist/dll"),
      filename: "[name].[contenthash].dll.js",
      library: "[name]_dll",
      // NOTE: output.clean breaks LibManifestPlugin manifest emission in
      // webpack 5.88 (dist/dll is cleaned by build-desk.mjs instead).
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
      extensions: [".tsx", ".ts", ".js", ".md"],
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
          use: ["style-loader", "css-loader", "postcss-loader"],
        },
        {
          test: /\.less$/,
          use: ["style-loader", "css-loader", "postcss-loader", "less-loader"],
        },
        {
          test: /\.(md|html|txt|text|xsl)$/,
          loader: "raw-loader",
          options: {},
        },
        {
          test: /\.(png|jpg|jpeg|gif|ico)$/,
          type: "asset/resource",
          generator: {
            filename: "assets/[name][ext][query]",
          },
        },
      ],
    },
    optimization: {
      minimize: true,
      minimizer: [
        new TerserPlugin({
          minify: TerserPlugin.esbuildMinify,
          terserOptions: {
            target: "es2015",
          },
        }),
      ],
    },
    plugins: [
      new webpack.NormalModuleReplacementPlugin(/^node:/, (resource) => {
        resource.request = resource.request.replace(/^node:/, "");
      }),
      new webpack.DllPlugin({
        name: "[name]_dll",
        path: path.resolve(__dirname, "dist/dll/[name]-manifest.json"),
        // Record every module in the DLL bundle (not only entry modules),
        // so subpath imports and transitive deps get intercepted too.
        entryOnly: false,
      }),
    ],
  };

  return config;
};
