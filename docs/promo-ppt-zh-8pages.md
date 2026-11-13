# SALLY SUITE 宣传材料｜中文精简版（8 页）

> 用途：销售微信/邮件 PDF、Gamma/Canva/WPS AI 幻灯片生成 brief。  
> 产品：**SALLY SUITE / Sally 企业智能办公套件** · 对标 WorkBuddy 体验，强调 Office/WPS/OnlyOffice 深度集成与私有化部署。  
> 规格：**8 页 · 16:9**；亦可导出竖版长图（每页一屏滚动）。

> **对外用语（现网）：**「**项目**」= 文件工作区，**无**项目 IM 群。  
> **两条文档链路：** ① **主页 Agent 会话** → Agent + **OfficeCLI** 在服务器上创建/编辑/**批量处理**工作区文件；② **协同编辑页** → **OnlyOffice API** 多人改**同一份**文档，无需拷贝合并。另：**Office / WPS AI 插件**在桌面套件里改稿。卖点之一 = **多端同一 Agent 能力**。

**视觉参考（必对齐）：** [`docs/images/sally-suite-promo-visual-reference.png`](images/sally-suite-promo-visual-reference.png) — Sally 官方宣传图：亮色企业科技风，**禁止整 deck 暗色背景**。

---

## 视觉规范（亮色 · 与参考图一致）

| 维度 | 规范 |
|------|------|
| **基调** | 明亮、干净、现代 B2B；白底或极浅灰（#F8FFFE ~ #FFFFFF），**不用**深蓝全屏暗色 |
| **主色** | 薄荷绿 / 翡翠绿渐变（约 `#6EE7B7` → `#10B981` → `#059669`），Sally 层叠方块 Logo 同色系 |
| **辅助** | 浅绿光晕、柔和 teal 曲线背景；标题深灰 `#1F2937`，正文 `#4B5563` |
| **组件** | 玻璃态卡片（半透明白 + 轻 blur + 细绿描边）；轻 3D / 等距 UI 卡片；Office 四件套图标条 |
| **Agent 意象** | 可选：白色友好机器人头 + 绿色数字眼 + 能量连线（Think / Plan / Work / Scale 胶囊标签） |
| **阴影** | 软 drop shadow，避免硬黑阴影 |
| **字体** | 无衬线（Inter / PingFang SC / 思源黑体），标题粗、正文 Regular |
| **禁止** | 整页黑/深蓝背景、霓虹赛博暗色、虚假客户 Logo、与 Microsoft 官方混淆的商标 |

---

## 全局设计提示词（复制给 AI 幻灯片工具）

```
请设计 8 页、16:9 横版 B 端宣传 PPT。产品名：SALLY SUITE — 企业级 AI 办公智能体。
副标题：服务端批量改稿 · OnlyOffice 多人同屏 · Office/WPS 插件 · 内网可部署。

视觉风格严格参考 Sally 亮色宣传图：white / mint-green enterprise tech aesthetic。
背景以白色和浅薄荷绿渐变曲线为主；主色 emerald/mint green（#10B981 系）；
玻璃态 floating UI 卡片、轻 3D 等距、绿色能量连线；左文右图或中心 Agent hub 构图。
可选 Sally 机器人 mascot、Office Word/Excel/PPT/Outlook 图标条。
每页一个主信息点，留白充足。整份 PPT 保持亮色，不要 dark mode / navy slide background。
调性：专业、可落地、安全合规；不说「替代员工」，说「提效、可控、可定制」。
禁止：虚假客户 Logo、与 Microsoft 官方混淆的商标、夸大 100% 自动化。
最后一页 CTA：部署咨询 + 定制开发 + 联系方式占位（CTA 可用实心绿色按钮 #059669 白字）。
```

---

## 第 1 页｜封面

**主标题：** SALLY SUITE  
**副标题：** 企业级 AI 办公智能体 — 聊天 · 协同 · 插件 · 私有化  

**一句话：** 主页用 OfficeCLI 在服务器上创建和批量处理 Office 文件；协同页 OnlyOffice 多人改同一稿；Office/WPS 里也能装 AI 插件——多端一套 Agent。

**画面：** 白底 + 浅绿流线背景；左：Sally Logo + 主副标题 + Office 四图标；右：机器人 hub + 四张玻璃态能力卡片（文档/表格/演示/邮件），风格同参考图。

---

## 第 2 页｜痛点 → 解法

**主标题：** 让 AI 进「真文档」，而不是停在对话框  

| 痛点 | SALLY 解法 |
|------|------------|
| 纯聊天改不了版式/公式 | 主页 **OfficeCLI** + Agent **批量**创建/改服务器上的 docx/xlsx/pptx |
| 多人改一稿要来回拷贝合并 | **协同页 OnlyOffice**：多人同屏编辑**一份**在线文档 |
| 习惯桌面 Office/WPS | **AI 加载项**侧边栏，自然语言改当前文档 |
| 数据要留在内网 | **Sally Enterprise** Docker 部署 + 可选私有大模型 |

**画面：** 三岔 → 汇到「服务器同一份文件」：① Agent+OfficeCLI ② OnlyOffice 多光标 ③ Office/WPS 插件。**勿画**项目 IM 群。

---

## 第 3 页｜核心差异（对标 WorkBuddy）

**主标题：** 服务端批量 + 多人同屏 + 多端 AI  

**三条价值（当前已落地，按此对外讲）：**

1. **服务器上批量办文档：** 在**主页 Agent 会话**里下达任务，Agent 调用 **OfficeCLI** 在工作区**创建、编辑、批量处理**磁盘上的 Office 文件——适合生成、规整、批改多份材料。
2. **一份文档，多人同改：** 进入**协同编辑页**，用 **OnlyOffice API** 实时协同；同事同时改**同一份**稿，**不用**邮件传附件、手工合并版本。
3. **多端同一能力：** 浏览器企业版 + **Microsoft Office / WPS AI 插件**（桌面改稿）+ 可选桌面客户端；同一 Agent 内核，内网私有化部署。

**画面：** 上：Agent → OfficeCLI → 服务器文件夹（批量）；下：OnlyOffice 多光标「单文档」；角标：Office/WPS 插件图标。

**本页勿讲：** 项目 IM 群、外链访客、在线/离线互斥写盘（PRD 规划，现网未承诺）。

---

## 第 4 页｜两种界面 + 桌面插件（销售必讲）

**主标题：** 主页批量改盘上的文件 · 协同页多人改同一份稿  

| 场景 | 用什么 | 解决什么 |
|------|--------|----------|
| **主页 Agent 会话** | **OfficeCLI** | 创建/编辑 docx·xlsx·pptx；Agent **批量**处理工作区里多份文件 |
| **协同编辑页** | **OnlyOffice API** | 多人同时在线编辑**同一文档**；分享后同屏改稿，免拷贝合并 |
| **Office / WPS** | **AI 加载项** | 员工在熟悉的 Word/Excel/PPT/WPS 里用 AI 改当前文档 |

- **工作区：** 上传文件、预览文件，使用`Python`，`OfficeCLI`执行批量文件处理任务。  
- **分工：** OfficeCLI 侧重**服务器侧生成与批处理**；OnlyOffice 侧重**多人协同**；插件侧重**桌面习惯不改**。

**画面：** 左栏主页（聊天 + OfficeCLI → 服务器）；右栏协同页（OnlyOffice 70% + 可选 Agent 侧栏）；底部 Office/WPS 图标条。

**本页勿讲：** 协同页必须用 OfficeCLI 改盘（协同页走 OnlyOffice）；三会话 / 项目群（未上线）。

---

## 第 5 页｜全场景一张图

**主标题：** 一个 Agent 内核 — 浏览器 · 协同 · Office · WPS · 桌面  

```
        ┌─────────────────────────────────────┐
        │     packages/chat-list 核心          │
        │  Agent · OfficeCLI · MCP · 流式 LLM   │
        └──────────────┬──────────────────────┘
     ┌─────────────────┼─────────────────┐
     ▼                 ▼                 ▼
 浏览器企业版        Office / WPS        desk-chat（可选）
 主页 OfficeCLI      AI 加载项改稿       本地文件 Agent
 批量 + 协同页 OO    桌面套件内嵌        │
     │                 │                 │
     └─────────────────┴─────────────────┘
              Sally Enterprise（内网 Docker）
```

**要点：** 同一份文件在服务器；**批处理走主页 CLI，多人改稿走 OnlyOffice，桌面走插件**——销售强调「多端、不拷版、可私有化」。

---

## 第 6 页｜私有化部署

**主标题：** Sally Enterprise — 内网 Docker 一键部署  

- `docker compose up`：Fastify + PostgreSQL + JWT  
- 无积分/订阅 SaaS 模块；管理员 `/admin` 管用户、模型、插件安装指引  
- 模型 Provider 后台配置（OpenAI 兼容 / DeepSeek / Qwen / 内网 Ollama）  
- 数据目录 `DATA_DIR` 本地 volume；支持 Nginx HTTPS + SSE 流式

**画面：** 容器图 + 盾牌 + 「数据不出域（模型可内网）」。

---

## 第 7 页｜可定制智能体（技术买家）

**主标题：** 智能体可定制 — 技能 · MCP · 受控 Shell  

**一句话：** 不是固定 Copilot。企业自己定义 Agent：写指令、装技能、接 MCP、并限制它能跑哪些命令。

| 能力             | 对外怎么讲                                                                    |
| -------------- | ------------------------------------------------------------------------ |
| **自定义 Agent**  | 名称、人设指令、可用工具；多 Agent，`@mention` 切换；后台可增删改                                |
| **技能 Skills**  | 可复用工作流（`SKILL.md`）；技能市场安装；对话里沉淀成长期技能                                     |
| **MCP 管理**     | 网关接入企业系统；用户可添加自己的 MCP Server                                             |
| **Shell / 文件** | 三档：只读 / 工作区可写 / 完全访问。完全访问默认关闭，需管理员开启且 Linux Landlock 可用，否则自动降为工作区写入并逐条审批 |

**画面：** 左侧一张「自定义 Agent」玻璃卡片（指令 + 已装技能 + MCP 插头 + Shell 权限档）；右侧亮色架构图（见下）。勿画暗色机房、勿画项目 IM 群。

**架构（销售简化，在** `docs/architecture.md` **上补了协同页）：**  
源码总图还没有 OnlyOffice 多人同屏这条链路。本页按现网对外口径画：**插件宿主** 与 **协同文档服务** 分开。

```
使用端
  浏览器主页 Agent          协同编辑页                 Office / WPS 插件
  OfficeCLI 批量改工作区     OnlyOffice 多人同屏改一稿   侧边栏改当前文档
            └────────────┬────────────┘
                         ▼
                  同一 Agent 内核
         自定义 Agent · Skills · MCP · Tools · 会话
                         ▼
           Sally Enterprise（Fastify + PostgreSQL）
      模型代理 · Shell 三档权限 · 文件沙箱 · /admin
                    ┌────┴────┐
                    ▼         ▼
            LLM（可内网）   OnlyOffice Document Server
```

**架构图出图提示词（16:9，亮色，可直接贴给出图工具）：**

```
16:9 bright enterprise architecture diagram, white background with soft mint-green curves, NOT dark navy.
Title in Chinese: 同一 Agent 内核 · 多端接入.
Left column, three glass cards stacked: 「浏览器主页」OfficeCLI batch files on server; 「协同编辑页」OnlyOffice multi-cursor editing ONE document; 「Office / WPS 插件」sidebar editing the open file.
Center hub glass card, emerald accent #10B981: chat-list Agent runtime — 自定义 Agent, Skills, MCP plugs, Tools.
Bottom bar: Sally Enterprise Docker — Fastify + PostgreSQL, shell permission badges 只读 / 工作区可写 / 完全访问, admin shield.
Two small nodes under the bar: 「内网 LLM」and 「OnlyOffice Document Server」, thin green connector lines.
Style: clean B2B infographic, PingFang / Inter, deep gray labels #1F2937, glassmorphism, soft shadow, plenty of whitespace.
No fake customer logos, no Microsoft trademark confusion, no cyberpunk, no server-room photo.
```

---

## 第 8 页｜CTA

**主标题：** 安装 · 部署 · 定制 — 预约 30 分钟方案演示  

| 快速体验 | 私有化交付 | 定制开发 |
|----------|------------|----------|
| 浏览器 POC | Docker + 运维手册 | 行业 Agent |
| Office/WPS 插件试用 | 模型与 SSO 对接 | MCP 对接 ERP/CRM |
| OnlyOffice 协同演示 | 多实例 / 反代方案 | OEM 品牌与 workflow |

**联系方式占位：** `[销售姓名]` · `[电话/微信]` · `[Demo URL]`  

**演讲者备注（30 秒）：**  
内网部署 Sally：主页 Agent 用 OfficeCLI 在服务器上创建和批量改 Office 文件；要多人改同一份稿，开 OnlyOffice 协同页，不用来回拷贝合并；员工还可以在 Office、WPS 里装 AI 插件改文档。浏览器、协同、桌面插件一套 Agent，支持定制与私有化。

---

## 附录：竖版长图单 prompt（可选）

```
Vertical B2B infographic, 8 panels, SALLY SUITE enterprise AI office,
bright white and mint-green gradient background (NOT dark navy),
glassmorphism UI cards, friendly white robot mascot green glowing eyes,
chat-first Agent home with OfficeCLI batch on server files,
OnlyOffice multi-user single-document co-editing (no merge hell),
Office WPS add-in row, Docker private deploy,
Office WPS plugins, clean Chinese sans-serif, Sally emerald green #10B981 accents, professional brochure
```
