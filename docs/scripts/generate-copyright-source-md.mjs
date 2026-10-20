#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const ROOT = path.resolve(import.meta.dirname, '../..');
const require = createRequire(path.join(ROOT, 'packages/chat-list/package.json'));
const ts = require('typescript');
const OUT = path.join(ROOT, 'docs', '软著源代码摘录-四助手.md');

const SECTIONS = [
  {
    title: '一、公共类型与插件基类',
    description:
      '定义 DocType、Platform、IChatPlugin 接口及 ChatPluginBase 抽象基类，是文档、表格、幻灯片、邮件四类助手 Agent 的共用契约与工具方法实现。',
    files: ['packages/chat-list/types/plugin.tsx'],
  },
  {
    title: '二、客户端联网与模型对话',
    description:
      'HTTP 客户端封装（鉴权头、重试、流式请求）及 chat/completions 调用，四助手经此访问后端模型代理。',
    files: [
      'packages/chat-list/utils/request.ts',
      'packages/chat-list/service/message.ts',
    ],
  },
  {
    title: '三、日志服务',
    description: '各助手入口在 render() 时调用的日志初始化与上报逻辑。',
    files: ['packages/chat-list/service/log.ts'],
  },
  {
    title: '四、聊天状态与 Agent 调度',
    description:
      'ChatProvider 维护会话、模型、插件、消息总线订阅与 sendMsg/chatByModel 等核心状态，四类助手共用同一套 Agent 运行时。',
    files: ['packages/chat-list/store/chatContext.tsx'],
  },
  {
    title: '五、应用根组件与聊天主界面',
    description:
      'Main 组装 User / Chat / 主题等 Provider 并挂载路由；chat-panel 为侧边栏聊天区与导航布局。',
    files: [
      'packages/chat-list/components/main/index.tsx',
      'packages/chat-list/pages/chat-panel/index.tsx',
      'packages/chat-list/components/chat-list/index.tsx',
    ],
  },
  {
    title: '六、文档助手（Word / WPS 文字）',
    description:
      '文档类型插件注册表与 Sally 文档 Agent 实现；apps/doc 为 Word 宿主加载的内存路由入口。',
    files: [
      'packages/chat-list/plugins/doc.tsx',
      'packages/chat-list/plugins/sally-doc/index.tsx',
      'packages/chat-list/apps/doc/index.tsx',
    ],
  },
  {
    title: '七、表格助手（Excel / WPS 表格）',
    description: '表格类型插件与 Sally 表格 Agent；apps/sheet 为 Excel 宿主入口。',
    files: [
      'packages/chat-list/plugins/sheet.tsx',
      'packages/chat-list/plugins/sally-sheet/index.tsx',
      'packages/chat-list/apps/sheet/index.tsx',
    ],
  },
  {
    title: '八、幻灯片助手（PowerPoint / WPS 演示）',
    description: '幻灯片类型插件与 Sally 幻灯片 Agent；apps/slide 为 PPT 宿主入口。',
    files: [
      'packages/chat-list/plugins/slide.tsx',
      'packages/chat-list/plugins/sally-slide/index.tsx',
      'packages/chat-list/apps/slide/index.tsx',
    ],
  },
  {
    title: '九、邮件助手（Outlook）',
    description: '邮件类型插件与 Sally 邮件 Agent；apps/email-v2 为 Outlook 侧边栏入口（docType 为 email）。',
    files: [
      'packages/chat-list/plugins/email-v2.tsx',
      'packages/chat-list/plugins/sally-email-v2/index.tsx',
      'packages/chat-list/apps/email-v2/index.tsx',
    ],
  },
  {
    title: '十、服务端 API 与模型路由（web-chat）',
    description:
      'Next.js 后端节选：短信登录校验、用户状态与项目列表、大模型对话代理及多供应商路由，与说明书中的登录、模型与项目管理能力对应。',
    files: [
      'web-chat/service/auth.ts',
      'web-chat/app/api/auth/sms/verify/route.ts',
      'web-chat/app/api/user/check_state/route.ts',
      'web-chat/app/api/project/get_projects/route.ts',
      'web-chat/llm/router.ts',
      'web-chat/app/api/chat_proxy/route.ts',
    ],
  },
];

function countCodeLines(content) {
  return content.split('\n').length;
}

function stripComments(source, relPath) {
  const kind = relPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(
    relPath,
    source,
    ts.ScriptTarget.Latest,
    true,
    kind
  );
  const printer = ts.createPrinter({ removeComments: true });
  let result = printer.printFile(sf);
  result = result.replace(/\n{3,}/g, '\n\n');
  if (!result.endsWith('\n')) result += '\n';
  return result;
}

function langFor(file) {
  if (file.endsWith('.tsx')) return 'tsx';
  if (file.endsWith('.ts')) return 'typescript';
  return 'text';
}

let totalLines = 0;
const fileList = [];

let md = `# SALLY SUITE 四助手源代码摘录（软著材料）

| 项目 | 内容 |
| --- | --- |
| 软件名称 | SALLY SUITE 办公智能助手软件 |
| 摘录范围 | 四助手客户端、联网对话层、服务端 API 节选 |
| 核心路径 | \`packages/chat-list\`、\`web-chat\` |
| 生成说明 | 按模块依赖顺序排列；摘录代码已去除 \`//\`、\`/* */\` 等注释 |

本文档由仓库内源文件自动拼接生成，供软件著作权登记时粘贴源代码使用。排列顺序遵循 **被引用模块在前、引用方在后**，与 TypeScript \`import\` 依赖方向一致。各代码块经 TypeScript 打印器处理，**已剔除全部注释**（含 JSDoc、块注释与行注释）。

---

`;

for (const section of SECTIONS) {
  md += `## ${section.title}\n\n${section.description}\n\n`;
  for (const rel of section.files) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) {
      console.error('Missing:', rel);
      process.exit(1);
    }
    const raw = fs.readFileSync(abs, 'utf8');
    const content = stripComments(raw, rel);
    const lines = countCodeLines(content);
    totalLines += lines;
    fileList.push({ rel, lines });
    md += `### \`${rel}\`（${lines} 行）\n\n`;
    md += '```' + langFor(rel) + '\n';
    md += content;
    if (!content.endsWith('\n')) md += '\n';
    md += '```\n\n';
  }
}

md += `---

## 摘录统计

| 源文件 | 行数 |
| --- | --- |
`;
for (const f of fileList) {
  md += `| \`${f.rel}\` | ${f.lines} |\n`;
}
md += `| **合计** | **${totalLines}** |\n\n`;

if (totalLines < 3000) {
  console.error(`Total lines ${totalLines} < 3000`);
  process.exit(1);
}

fs.writeFileSync(OUT, md, 'utf8');
console.log(`Wrote ${OUT} (${totalLines} lines of code)`);
