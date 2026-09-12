# SALLY SUITE — Office 智能助手 架构概览（客户版）

> 面向客户展示：从业务价值到技术实现，一张图讲清楚。仅覆盖 Microsoft Office（Word / Excel / PowerPoint / Outlook）。

## 架构图

```mermaid
flowchart TB
    classDef biz fill:#E8F1FF,stroke:#2F6FED,color:#0B3D91
    classDef tech fill:#F5F7FA,stroke:#8A94A6,color:#333

    subgraph L1["💼 业务层 — 在熟悉的 Office 里直接对话工作"]
        direction LR
        W["📄 Word<br/>写文档 / 改格式 / 排版"]
        X["📊 Excel<br/>表格分析 / 公式 / 图表"]
        P["📽️ PowerPoint<br/>生成幻灯片 / 配图 / 大纲"]
        O["✉️ Outlook<br/>读写邮件 / 日程 / 待办"]
    end

    subgraph L2["🤖 智能助手层 — SALLY Agent 侧边栏（插件）"]
        direction LR
        UI["聊天交互界面<br/>自然语言对话 / 消息卡片"]
        AGENT["智能体（Agent）<br/>写作助手 · 数据分析师<br/>PPT 设计师 · 邮件秘书"]
        TOOL["操作能力（工具）<br/>读写文档 · 执行公式<br/>生成 PPT · 收发邮件"]
    end

    subgraph L3["🏢 企业服务层 — 私有化部署（数据不出企业）"]
        direction LR
        AUTH["账号与权限<br/>统一登录"]
        AGTMGR["Agent 管理<br/>提示词 / 权限配置"]
        PROXY["模型网关<br/>统一调用大模型"]
        LOG["审计与日志<br/>使用记录可追溯"]
    end

    subgraph L4["🧠 模型层"]
        LLM["大语言模型<br/>OpenAI / DeepSeek 等兼容接口<br/>可对接企业自选模型"]
    end

    USR["👩‍💼 企业员工"] -->|自然语言下达任务| L1
    L1 -->|"插件嵌入 Office 界面<br/>（Office.js 官方扩展机制）"| L2
    L2 -->|"HTTPS 加密请求 / 流式响应"| L3
    L3 --> PROXY --> LLM
    L2 -.->|操作指令| L1

    class L1,L2 biz
    class L3,L4 tech
```

## 一句话说明

**员工在 Word / Excel / PowerPoint / Outlook 中，通过侧边栏用自然语言让 AI 助手直接完成文档、表格、幻灯片和邮件工作；助手由企业私有化部署的服务统一管理账号、权限、模型与审计，数据不出企业，模型可自选。**


## 生图模型提示词（text-to-image prompt）

### 中文版

> 一张现代企业级 SaaS 产品架构图，横向宽幅，扁平化设计，商务蓝色系（#2F6FED 主色 + 浅蓝/灰底），白色背景，圆角卡片 + 细线连接箭头，清晰的中文字标签。
>
> 自下而上分为四层（或自上而下均可，保持层级分明）：
>
> 1. **用户层（顶部）**：一个企业员工的扁平人物图标，标注"企业员工 · 自然语言下达任务"。
> 2. **业务层**：并排四个 Microsoft Office 应用扁平图标卡片——蓝色 Word 文档图标（"写文档 · 排版"）、绿色 Excel 表格图标（"表格分析 · 公式图表"）、橙色 PowerPoint 图标（"生成幻灯片 · 配图"）、蓝色 Outlook 信封图标（"邮件 · 日程 · 待办"），标签为"💼 业务层：在熟悉的 Office 里直接对话工作"。
> 3. **智能助手层**：三个并排卡片——"聊天交互界面"、"智能体 Agent（写作助手 / 数据分析师 / PPT 设计师 / 邮件秘书）"、"操作工具（读写文档 / 公式 / 生成PPT / 收发邮件）"，层标签"🤖 SALLY 智能助手侧边栏（Office 插件）"。该层与业务层之间用双向箭头连接，注明"嵌入 Office 界面"。
> 4. **企业服务层**：四个小卡片——"账号与权限"、"Agent 管理"、"模型网关"、"审计与日志"，层标签"🏢 企业私有化部署 · 数据不出企业"。
> 5. **模型层（底部）**：一个大脑/芯片图标，标注"大语言模型（OpenAI / DeepSeek / 企业自选模型）"。
>
> 层与层之间用向下箭头连接，助手层到服务层标注"HTTPS 加密"。整体风格：简洁、专业、留白充足、无照片、无 3D 效果，类似阿里云/微软 Azure 官网架构图风格，4K 高清。

### 英文版（适用于 Midjourney / DALL·E / SDXL 等）

> A modern enterprise SaaS product architecture diagram, wide horizontal layout, flat design, corporate blue color scheme (#2F6FED primary with light blue and gray accents), white background, rounded-corner cards with thin connecting arrows, clean Chinese text labels.
>
> Four distinct horizontal layers, top to bottom:
> 1. **User layer**: a flat business-person icon labeled "Enterprise Employee".
> 2. **Business layer**: four Microsoft Office app icons side by side — blue Word document icon (document writing & formatting), green Excel spreadsheet icon (data analysis & charts), orange PowerPoint icon (slide generation), dark-blue Outlook envelope icon (email, calendar, tasks).
> 3. **AI assistant layer**: three cards — "Chat UI", "AI Agents (writing / data / slides / email)", "Tools (read-write docs, formulas, slides, email)", connected to the business layer with bidirectional arrows labeled "embedded Office pane".
> 4. **Enterprise private deployment layer**: four small cards — "Auth & Permissions", "Agent Management", "Model Gateway", "Audit & Logs", with a badge "Data stays inside enterprise".
> 5. **Model layer (bottom)**: a brain/chip icon labeled "LLM (OpenAI / DeepSeek / custom)".
>
> Style: clean, professional, generous whitespace, flat vector illustration, similar to Microsoft Azure / Alibaba Cloud official architecture diagrams, no photos, no 3D, high detail, 4K.

