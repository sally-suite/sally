# 图片预览标注与生图/编辑能力

## 概述

Desk 图片预览支持点/框标注与预制编辑意图，写入 `DataContextItem`；`create_images` 与 `POST /api/images/generations` 统一入口，**有参考图即编辑、无参考图即生成**。生图模型在 web-admin 独立配置，支持按模型勾选 `generate` / `edit` 及分别设置默认模型。

## 上下文类型

### `image_annotation`

```ts
interface ImageAnnotationData {
  filePath: string;
  projectId?: number;
  marks: ImageAnnotationMark[];
}
```

坐标均为相对图片宽高的 **0–100 百分比**。

### `image_reference`

```ts
{ filePath: string; projectId?: number }
```

## API

### `POST /api/images/generations`

| 字段 | 说明 |
|------|------|
| `model` | 可选；缺省用默认生图或默认编辑 |
| `prompt` | 必填 |
| `images` | 参考图数组；**非空 → 编辑** |
| `n`, `size`, `quality`, `style`, `response_format` | 同 OpenAI Images |

响应：`ImageGenerations`（`data[].url` 或 `b64_json`）。

### `POST /api/image_models/get_models`

返回 `{ list, defaultGenerate, defaultEdit }`。

## 适配器（admin `adapter` 字段）

| adapter | generate | edit |
|---------|----------|------|
| `openai-generations` | `images.generate` | — |
| `openai-edits` | — | `images.edit` |
| `openai-unified` | generate | edit（同厂商双接口） |
| `chat-image-output` | chat completions 出图 | 多模态 messages |

模型须声明 `capabilities: ['generate']` 和/或 `['edit']`；路由层校验，不支持则 400。

## create_images 工具

- `prompt`, `image_paths[]`, `model?`, `size?`
- 无 `image_paths` → 生成；有 → 编辑（读项目文件为 base64 填入 `images`）

## 相关源码

- 预览：`packages/chat-list/components/file-preview/image-preview-*.tsx`（编辑工具栏贴在图片底边**下方**留白处，随图片平移/缩放水平对齐，不压住图画；标注层仍对齐图片）
- 类型：`packages/chat-list/types/context-image.ts`
- 工具：`packages/chat-list/tools/common/create-image/`
- 服务端：`desk-chat/server/src/routes/images.ts`、`service/image-model.ts`、`llm/image/`
- 管理：`desk-chat/web-admin/src/pages/ImageModels.tsx`、`constants/image-model-presets.ts`

## Web-admin 生图模型配置

与文本模型页布局一致：**左侧供应商列表**，右侧按供应商展示内置模型卡片，填写 **API Key** 后用开关启用/停用；「全部」汇总已配置模型（默认生图/编辑、编辑、删除）。适配器与 Base URL 随预设自动填写，铅笔图标打开高级选项。自定义模型走左侧「自定义」。