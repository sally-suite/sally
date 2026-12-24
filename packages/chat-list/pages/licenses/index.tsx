import React from 'react';

const licenses = [
  { name: 'React', version: '18', license: 'MIT', url: 'https://github.com/facebook/react' },
  { name: 'React Router', license: 'MIT', url: 'https://github.com/remix-run/react-router' },
  { name: 'React i18next', license: 'MIT', url: 'https://github.com/i18next/react-i18next' },
  { name: 'Radix UI', license: 'MIT', url: 'https://www.radix-ui.com/' },
  { name: 'Tailwind CSS', license: 'MIT', url: 'https://github.com/tailwindlabs/tailwindcss' },
  { name: 'Lucide Icons', license: 'ISC', url: 'https://github.com/lucide-icons/lucide' },
  { name: 'ECharts', version: '5', license: 'Apache-2.0', url: 'https://github.com/apache/echarts' },
  { name: 'Mermaid', license: 'MIT', url: 'https://github.com/mermaid-js/mermaid' },
  { name: 'Marked', license: 'MIT', url: 'https://github.com/markedjs/marked' },
  { name: 'CodeMirror', license: 'MIT', url: 'https://github.com/codemirror/codemirror5' },
  { name: 'KaTeX', license: 'MIT', url: 'https://github.com/KaTeX/KaTeX' },
  { name: 'MathLive', license: 'MIT', url: 'https://github.com/arnog/mathlive' },
  { name: 'Cytoscape', version: '3.23.0', license: 'MIT', url: 'https://github.com/cytoscape/cytoscape.js' },
  { name: 'react-dropzone', license: 'MIT', url: 'https://github.com/react-dropzone/react-dropzone' },
  { name: 'FileSaver.js', license: 'MIT', url: 'https://github.com/eligrey/FileSaver.js' },
  { name: 'html2canvas', license: 'MIT', url: 'https://github.com/niklasvh/html2canvas' },
  { name: 'JSZip', version: '3', license: 'MIT', url: 'https://github.com/Stuk/jszip' },
  { name: 'Mammoth.js', license: 'BSD-2-Clause', url: 'https://github.com/mwilliamson/mammoth.js' },
  { name: 'docx', license: 'MIT', url: 'https://github.com/dolanmedia/docx' },
  { name: 'PptxGenJS', license: 'MIT', url: 'https://github.com/gitbrent/PptxGenJS' },
  { name: 'xlsx (SheetJS)', license: 'Apache-2.0', url: 'https://github.com/SheetJS/sheetjs' },
  { name: 'PDF.js', license: 'Apache-2.0', url: 'https://github.com/mozilla/pdf.js' },
  { name: 'OpenAI SDK', license: 'Apache-2.0', url: 'https://github.com/openai/openai-node' },
  { name: 'Pyodide', version: '0.25', license: 'Apache-2.0', url: 'https://github.com/pyodide/pyodide' },
  { name: 'localForage', license: 'Apache-2.0', url: 'https://github.com/localForage/localForage' },
  { name: 'idb', license: 'ISC', url: 'https://github.com/jakearchibald/idb' },
  { name: 'Zod', license: 'MIT', url: 'https://github.com/colinhacks/zod' },
  { name: 'date-fns', version: '2.28.0', license: 'MIT', url: 'https://github.com/date-fns/date-fns' },
  { name: 'dayjs', license: 'MIT', url: 'https://github.com/iamkun/dayjs' },
  { name: 'clsx', license: 'MIT', url: 'https://github.com/lukeed/clsx' },
  { name: 'class-variance-authority', license: 'Apache-2.0', url: 'https://github.com/joe-bell/cva' },
  { name: 'Tailwind Merge', license: 'MIT', url: 'https://github.com/dcastil/tailwind-merge' },
  { name: 'react-hook-form', license: 'MIT', url: 'https://github.com/react-hook-form/react-hook-form' },
  { name: 'canvg', license: 'MIT', url: 'https://github.com/canvg/canvg' },
  { name: 'react-dnd', license: 'MIT', url: 'https://github.com/react-dnd/react-dnd' },
  { name: 'react-error-boundary', license: 'MIT', url: 'https://github.com/bvaughn/react-error-boundary' },
  { name: 'react-markdown', license: 'MIT', url: 'https://github.com/remarkjs/react-markdown' },
  { name: 'remark-gfm', license: 'MIT', url: 'https://github.com/remarkjs/remark-gfm' },
  { name: 'rehype-katex', license: 'MIT', url: 'https://github.com/remarkjs/remark-math' },
  { name: 'emoji-mart', license: 'MIT', url: 'https://github.com/missive/emoji-mart' },
  { name: 'i18next', license: 'MIT', url: 'https://github.com/i18next/i18next' },
];

// Server dependencies
const serverLicenses = [
  { name: 'Fastify', version: '5', license: 'MIT', url: 'https://github.com/fastify/fastify' },
  { name: 'Sequelize', version: '6', license: 'MIT', url: 'https://github.com/sequelize/sequelize' },
  { name: 'Axios', license: 'MIT', url: 'https://github.com/axios/axios' },
  { name: 'Cheerio', license: 'MIT', url: 'https://github.com/cheeriojs/cheerio' },
  { name: 'Electron', version: '32', license: 'MIT', url: 'https://github.com/electron/electron' },
  { name: 'Gray Matter', license: 'MIT', url: 'https://github.com/jonschlinkert/gray-matter' },
  { name: 'Zod', license: 'MIT', url: 'https://github.com/colinhacks/zod' },
  { name: 'jsonwebtoken (JWT)', license: 'MIT', url: 'https://github.com/auth0/node-jsonwebtoken' },
  { name: 'ElephantSQL (PostgreSQL)', license: 'PostgreSQL', url: 'https://www.postgresql.org/' },
  { name: 'SQLite3', license: 'BSD-3-Clause', url: 'https://github.com/sqlite/sqlite' },
  { name: 'MCP SDK (Model Context Protocol)', license: 'MIT', url: 'https://github.com/modelcontextprotocol/typescript-sdk' },
  { name: 'paper-search-mcp', version: '0.2.6', license: 'MIT', url: 'https://github.com/Dianel555/paper-search-nodejs', author: 'Dianel' },
  { name: 'zotero-mcp', license: 'MIT', url: 'https://github.com/kujenga/zotero-mcp', author: 'Aaron Taylor' },
];

export default function LicensesPage() {
  return (
    <div className="p-6 overflow-y-auto h-full">
      <h1 className="text-2xl font-bold mb-6">Open Source Licenses & Third-Party Dependencies</h1>
      <p className="text-muted-foreground mb-8">
        This application uses the following open source projects. We are grateful for their contributions.
      </p>

      <section className="mb-10">
        <h2 className="text-lg font-semibold mb-4">Frontend Dependencies</h2>
        <div className="grid gap-2">
          {licenses.map((item, index) => (
            <div
              key={index}
              className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-sm font-medium truncate">{item.name}</span>
                <span className="text-xs text-muted-foreground shrink-0">{item.version}</span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">{item.license}</span>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-muted-foreground hover:text-primary transition-colors"
                >
                  GitHub ↗
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="text-lg font-semibold mb-4">Server & Desktop Dependencies</h2>
        <div className="grid gap-2">
          {serverLicenses.map((item, index) => (
            <div
              key={index}
              className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-sm font-medium truncate">{item.name}</span>
                <span className="text-xs text-muted-foreground shrink-0">{item.version}</span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">{item.license}</span>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-muted-foreground hover:text-primary transition-colors"
                >
                  GitHub ↗
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="text-lg font-semibold mb-4">License Descriptions</h2>
        <div className="text-sm text-muted-foreground space-y-3 p-4 rounded-lg border">
          <p>
            <strong className="text-foreground">MIT License</strong>: Permits free use, modification, and distribution with retention of copyright notice.
          </p>
          <p>
            <strong className="text-foreground">Apache License 2.0</strong>: Permits free use, modification, and distribution with retention of copyright notice and indication of changes.
          </p>
          <p>
            <strong className="text-foreground">BSD License</strong>: Permits free use and distribution with retention of copyright notice.
          </p>
          <p>
            <strong className="text-foreground">ISC License</strong>: Functionally equivalent to MIT, permits free use and distribution.
          </p>
          <p className="mt-4 text-xs">
            This page lists the primary direct dependencies. For a complete list of dependencies and license files, please refer to each project's GitHub repository.
          </p>
        </div>
      </section>
    </div>
  );
}
