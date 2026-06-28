# LLM Wiki 技术方案

**基于文件夹的知识库自动化构建**
适用场景：混合文档（PDF · Markdown · 代码）→ 半自动构建 → Claude 对话查询
版本 v1.0 · 2026-06

---

## 00 方案概述

本方案基于 Andrej Karpathy 提出的 LLM Wiki 模式，针对「混合文档文件夹」场景进行定制设计。核心思路：不同于传统 RAG 每次查询时从原始文档检索，LLM Wiki 让 AI **一次编译、持续维护**一个结构化知识库，知识随每份新文档复利增长。

| 维度 | 本方案设计 |
|------|-----------|
| 文档来源 | PDF / Markdown / 代码文件，统一放入 `raw/` 目录 |
| 触发方式 | 手动运行一条命令：`node wiki.js ingest` |
| 知识存储 | 结构化 Markdown 文件（`wiki/`），Git 可追踪 |
| 查询方式 | 粘贴 `wiki/index.md` 到 Claude 对话，按需深入 |
| 与 RAG 的区别 | 知识一次编译，不重复检索；答案已预先综合 |

> **关键**：Wiki 是一个持续增值的产物——每加入一份文档，所有相关页面都会更新，矛盾会被标注，交叉引用会自动建立。

---

## 01 目录结构设计

三层职责严格分离：原始资料层 · 知识层 · 规则层。

```
your-project/
├── CLAUDE.md              ← 规则层：告诉 LLM 如何维护 Wiki
├── wiki.js                ← 入口脚本：一条命令触发所有操作
├── raw/                   ← 原始资料层（只读，永不修改）
│   ├── pdfs/              ← PDF 文件
│   ├── docs/              ← Markdown / TXT / Word
│   ├── code/              ← 代码文件及 README
│   └── .processed         ← 已处理文件哈希记录（自动维护）
└── wiki/                  ← 知识层（LLM 生成并维护）
    ├── index.md           ← 所有页面目录（查询入口）
    ├── log.md             ← 操作日志
    ├── entities/          ← 实体：人物、工具、项目、模块
    ├── concepts/          ← 概念：理论、方法、框架
    └── synthesis/         ← 综合：对比分析、架构总览
```

> **提示**：`raw/` 目录内容由你管理，`wiki/` 目录完全由 LLM 维护。两者不要混用，否则 LLM 可能修改原始资料。

---

## 02 文件预处理流程

在摄入之前，`wiki.js` 会先把所有文件转换为纯文本，再交给 Claude。各类型处理策略如下：

### PDF 文件

- 使用 `pdfplumber` 提取文字和表格（比 PyPDF2 更准确）
- 若 pdfplumber 提取内容为空（扫描件），自动切换 `pytesseract` OCR
- 提取结果写入 `raw/.cache/文件名.txt`，避免重复解析

### Markdown / TXT / Word

- Markdown：直接读取，保留标题层级结构
- Word (.docx)：使用 `python-docx` 提取段落和表格
- TXT：直接读取，按段落分块

### 代码文件

- 提取文件路径、顶部注释、函数/类签名、docstring
- 不提取完整函数体（避免噪音），只提取结构性信息
- 支持：`.js .js .ts .go .java .rs .cpp .sh`

> **注意**：代码文件建议配合 README 一起摄入，让 LLM 有足够上下文理解模块用途，而不只是看到函数签名。

---

## 03 CLAUDE.md 核心规则

`CLAUDE.md` 是整个系统最关键的文件——它决定了 LLM 如何理解、提取、组织和维护知识。

### ① 页面类型与归属规则

| 页面类型 | 归属标准 |
|---------|---------|
| `entities/` | 具体可命名的事物：模块名、类名、API、人物、工具、第三方库 |
| `concepts/` | 抽象概念：设计模式、算法思想、架构理念、业务规则 |
| `synthesis/` | 跨文档分析：多模块对比、系统架构总览、时间线、争议点 |

### ② 页面格式规范（entities 示例）

```markdown
# [实体名称]

**类型**: 模块 | API | 工具 | 第三方库 | 人物
**置信度**: 高 | 中 | 低
**最后更新**: YYYY-MM-DD

## 简介
一句话说明这个实体是什么。

## 关键信息
- 要点 1（附来源文件）
- 要点 2

## 与其他概念的关系
- 依赖 [[概念A]]：原因
- 对比 [[工具B]]：区别

## 来源
- `raw/pdfs/设计文档.pdf` — 第3章
```

### ③ 核心写作约束

- 只用 `raw/` 中已有的信息写 wiki，不从训练数据补充未验证内容
- 每个页面只覆盖一个概念；发现页面涵盖两个概念时，主动拆分
- 所有内部链接使用 `[[页面名]]` 格式，与文件名完全一致
- 发现矛盾时：并列两种说法 + 标注各自来源，不删除旧内容
- **置信度判断**：高 = 多来源一致；中 = 单一来源清晰；低 = 来源模糊或有矛盾

> **关键**：置信度标注是防止「幻觉传播」的核心机制——低置信度内容会在 lint 时被标记，提醒你去验证原始来源。

---

## 04 wiki.js 入口脚本

`wiki.js` 是整个系统的操作入口，封装了文件扫描、文本提取、Claude API 调用和 Wiki 写入四个步骤。

### 命令一览

| 命令 | 作用 |
|------|------|
| `node wiki.js ingest` | 扫描 `raw/`，处理所有新增/变更文件，更新 `wiki/` |
| `node wiki.js ingest raw/pdfs/xxx.pdf` | 只处理指定文件 |
| `node wiki.js lint` | 检查死链、孤立页面、低置信度内容 |
| `node wiki.js synthesis '主题'` | 生成跨文档综合分析页 |
| `node wiki.js status` | 显示 wiki 统计：页面数、最近更新、待处理文件 |

### ingest 内部工作流

**步骤 1 — 扫描 `raw/` 目录**
计算每个文件的 MD5 哈希，与 `.processed` 记录对比，找出新增和变更的文件。

**步骤 2 — 文本提取**
按文件类型调用对应解析器（pdfplumber / python-docx / 代码解析器），输出纯文本。

**步骤 3 — 构建 Claude 提示词**
将文本 + `CLAUDE.md` schema + 当前 `wiki/index.md` 一起打包，形成完整上下文。

**步骤 4 — 调用 Claude API**
使用 `claude-sonnet-4-6` 处理，流式输出，支持长文档分块处理。

**步骤 5 — 写入 wiki 文件**
解析 Claude 返回的 Markdown，写入对应 entities/concepts/synthesis 文件，更新 `index.md` 和 `log.md`。

> **提示**：已处理文件的哈希值保存在 `raw/.processed` 文件中。修改文档后重新运行 ingest，只有变更的文件会被重新处理——不会全量重跑。

---

## 05 提示词设计

提示词是整个系统中最影响输出质量的部分。`wiki.js` 在每次 ingest 时动态构建以下结构：

### 提示词结构（四段式）

| 段落 | 内容 |
|------|------|
| 系统角色 | 你是这个项目的 Wiki 维护者。你的职责是……（来自 CLAUDE.md） |
| 当前 Wiki 状态 | 粘贴 `wiki/index.md` 全文，让 LLM 了解已有页面，避免重复 |
| 新文件内容 | 提取后的纯文本，超过 8000 字时分块处理 |
| 任务指令 | 从上面的内容中识别实体和概念，更新或创建对应页面，以 JSON 格式返回操作列表 |

### Claude 返回格式（JSON）

```json
{
  "operations": [
    {
      "action": "upsert",
      "path": "entities/AuthService.md",
      "title": "AuthService",
      "content": "# AuthService\n\n**类型**: 模块\n..."
    },
    {
      "action": "update_index",
      "additions": ["entities/AuthService.md"],
      "log_entry": "2026-06-27 | ingest | auth-design.pdf | 新建 AuthService 页面"
    }
  ]
}
```

> **注意**：长文档（>8000 字）需要分块处理：先发送前半部分要求提取实体列表，再发送后半部分并附上已提取的实体列表进行补充，最后合并结果写入 wiki。

---

## 06 查询使用方式

知识库构建完成后，日常查询有三种使用姿势，从轻量到深度递进：

### 姿势一：轻量查询（推荐日常使用）

只把 `wiki/index.md` 粘贴给 Claude，附上你的问题。index.md 很小，不消耗多少 token：

```
[粘贴 wiki/index.md 内容]

问题：AuthService 和 TokenManager 之间的依赖关系是什么？
```

Claude 看到 index 后，如需深入会告诉你「请把 entities/AuthService.md 也粘贴进来」。

### 姿势二：深度查询

把整个 `wiki/` 目录的所有文件拼成一个上下文（通常 1–5 万字），一次性交给 Claude：

```bash
# 方法一：用 wiki.js 导出合并文件
node wiki.js export > wiki_full.md

# 方法二：用 cat 手动拼接
cat wiki/**/*.md > wiki_full.md
```

适合需要跨多个概念综合分析的复杂问题。

### 姿势三：综合分析

让 `wiki.js` 主动生成跨文档分析，结果写入 `wiki/synthesis/`：

```bash
node wiki.js synthesis '对比项目中所有认证方案的安全性'
node wiki.js synthesis '梳理数据库访问层的演化历史'
```

> **提示**：查询时告诉 Claude「只基于这份 wiki 回答，若信息不足请明确说明」，可以有效防止 Claude 用训练数据补充未验证的内容。

---

## 07 维护与质量保障

知识库最大的风险是随着时间推移逐渐腐化——旧信息未更新、死链累积、低置信度内容未验证。以下机制对此加以防范：

### 定期 lint 检查

建议每两周运行一次：

```bash
node wiki.js lint
```

lint 会检查并报告：

- 孤立页面（没有任何其他页面链接到它）
- 死链（`[[链接]]` 指向不存在的页面文件）
- 置信度标注为「低」的内容条目
- `index.md` 中缺失的页面，或页面未登记进 index

### 文件变更自动识别

`raw/` 中的文件被修改后，下次运行 ingest 时 `wiki.js` 会自动检测哈希变化，重新处理该文件，并在 wiki 页面中用 ⚠️ 标注「此内容已更新，请注意变更」。

### 矛盾处理规则

当新文档与已有 wiki 内容发生矛盾时，`CLAUDE.md` 中规定：

- 不删除旧内容
- 在页面中并列两种说法，格式：「来源A 说 X；来源B 说 Y」
- 将该条目的置信度降为「低」
- 在 `synthesis/` 创建或更新对应的争议分析页

---

## 08 技术栈与依赖

最小化依赖，零基础设施要求：

| 组件 | 说明 |
|------|------|
| Python 3.9+ | 主语言，wiki.js 脚本 |
| anthropic SDK | 调用 Claude API（`pip install anthropic`） |
| pdfplumber | PDF 文字和表格提取（`pip install pdfplumber`） |
| python-docx | Word 文件提取（`pip install python-docx`） |
| pytesseract | 可选，扫描 PDF 的 OCR 识别 |
| claude-sonnet-4-6 | 推荐模型：能力与成本平衡最佳 |
| Markdown 文件 | Wiki 存储格式，无需数据库 |
| Git（可选） | 对 `wiki/` 目录做版本控制，追踪知识演化 |

> **关键**：整个系统没有向量数据库、没有嵌入模型、没有服务器。所有状态都在文件系统上，可以 git clone、zip 备份、直接用任何编辑器打开。

---

## 09 快速上手步骤

### 环境准备

```bash
pip install anthropic pdfplumber python-docx
export ANTHROPIC_API_KEY='sk-ant-...'
```

### 初始化项目

```bash
# 下载 wiki.js 和 CLAUDE.md
mkdir -p raw/pdfs raw/docs raw/code wiki/entities wiki/concepts wiki/synthesis
node wiki.js init    # 生成 wiki/index.md 和 wiki/log.md
```

### 摄入第一批文件

```bash
# 把文档放入 raw/ 对应子目录后，运行：
node wiki.js ingest

# 输出示例：
# [1/3] 处理 raw/pdfs/design.pdf ... 提取 2847 字
# [2/3] 处理 raw/docs/readme.md ... 提取 612 字
# [3/3] 处理 raw/code/auth.js ... 提取函数签名 14 个
# 调用 Claude API ... 完成
# 新建页面: entities/AuthService.md, concepts/JWT.md
# 更新页面: entities/UserModel.md
# Wiki 现有 3 个页面，已写入 wiki/index.md
```

### 开始查询

```
# 打开 Claude 对话，粘贴以下内容：

[粘贴 wiki/index.md 的内容]

基于上面的 Wiki，请回答：项目里用了哪些认证方式？
```

---

## 10 成本估算

以下为典型场景下的 API 消耗参考（使用 claude-sonnet-4-6）：

| 场景 | 预估消耗 |
|------|---------|
| 首次摄入 20 份文档（平均 10 页/份） | 约 $0.5–1.5，视文档密度 |
| 日常新增 1–3 份文档 | 约 $0.05–0.20 / 次 |
| synthesis 综合分析 | 约 $0.10–0.30 / 次 |
| lint 检查 | 不调用 API，本地运行，$0 |

> **提示**：增量处理（只处理新增/变更文件）是控制成本的关键。`wiki.js` 的哈希检测机制确保同一份文档不会被重复摄入。

---

*LLM Wiki 技术方案 v1.0 · 2026-06*
