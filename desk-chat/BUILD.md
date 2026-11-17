# Electron 应用打包指南

本文档说明如何将 Sally Desktop Chat 应用打包为可分发的安装包。

## 前置要求

1. **Node.js 和 npm** - 确保已安装 Node.js (推荐 v18 或更高版本)
2. **依赖安装** - 运行 `npm install` 安装所有依赖
3. **服务器构建** - 确保 server 目录下的 Fastify 应用已构建（TypeScript 编译为 JavaScript）

## 快速开始

### 1. 安装依赖

```bash
cd desk-chat
npm install
npm run install:server
```

### 2. 准备应用图标 (可选)

将以下图标文件放置在 `assets/` 目录下：

- `icon.icns` (macOS)
- `icon.ico` (Windows)
- `icon.png` (Linux)

如果没有图标，应用会使用默认的 Electron 图标。

### 3. 打包应用

#### 打包当前平台

```bash
npm run dist
```

#### 打包特定平台

```bash
# Windows 平台
npm run dist:win

# macOS 平台
npm run dist:mac

# Linux 平台
npm run dist:linux
```

## 打包输出

打包完成后，安装包将生成在 `dist/` 目录下：

### macOS

- `Sally-1.13.0.dmg` - DMG 安装包
- `Sally-1.13.0-mac.zip` - ZIP 压缩包

### Windows

- `Sally Setup 1.13.0.exe` - NSIS 安装程序

### Linux

- `Sally-1.13.0.AppImage` - AppImage 格式
- `sally_1.13.0_amd64.deb` - Debian 包

## 构建说明

### 服务器构建流程

服务器代码已从 Next.js 迁移到 Fastify，构建流程如下：

1. **TypeScript 编译**：`npm run build:server` 会执行 `cd server && npm run build`，即 `tsc`
2. **编译产物**：TypeScript 源码从 `server/src/` 编译到 `server/dist/` 目录
3. **生产运行**：打包后的应用使用 `node server/dist/src/app.js` 启动（而非开发时的 `tsx`）

### 打包内容

打包时 `electron-builder` 会将以下内容作为 `extraResources` 包含到应用中：

| 资源 | 说明 |
|------|------|
| `server/dist/` | 编译后的 Fastify 服务器代码 |
| `server/node_modules/` | 服务器运行时依赖 |
| `server/package.json` | 服务器元信息 |
| `server/public/` | 静态资源文件 |
| `server/certificates/` | SSL 证书 |
| `server/database.sqlite` | SQLite 数据库文件（如存在） |
| `assets/` | 应用图标等资源 |
| `server/data/connectors-marketplace/` | MCP 连接器市场（构建前用 `npm run sync:connectors-marketplace` 填入，默认不进 git） |

### MCP 连接器市场（可选打进安装包）

目录约定：`desk-chat/server/data/connectors-marketplace/`（与运行时 `cwd/data/connectors-marketplace` 一致）。

发布前同步（默认从 `~/.workbuddy/connectors-marketplace` 拷贝）：

```bash
cd desk-chat
npm run sync:connectors-marketplace
npm run dist:mac   # 或其它 dist 目标
```

也可用 `CONNECTORS_MARKETPLACE_SOURCE=/path/to/marketplace` 指定来源。未同步时桌面端仍回退到本机 Workbuddy 目录。

## 高级配置

### 修改应用信息

编辑 `package.json` 中的以下字段：

- `name` - 应用内部名称
- `version` - 版本号
- `description` - 应用描述
- `author` - 作者信息

### 修改打包配置

在 `package.json` 的 `build` 字段中可以配置：

- `appId` - 应用唯一标识符
- `productName` - 显示给用户的应用名称
- 各平台特定的配置选项

## 常见问题

### 1. 打包失败

- 确保所有依赖都已正确安装
- 检查 Node.js 版本是否兼容
- 确保 server 目录下的 Fastify 应用已构建（`npm run build:server`）

### 2. 图标不显示

- 检查图标文件是否存在于 `assets/` 目录
- 确保图标文件格式正确
- 可以临时注释掉 package.json 中的 icon 配置

### 3. macOS 签名问题

- 如果没有开发者证书，可以设置 `"gatekeeperAssess": false`
- 用户可能需要在系统偏好设置中允许运行未签名应用

### 4. Windows 安全警告

- 未签名的应用可能触发 Windows Defender 警告
- 用户需要选择"仍要运行"来安装应用

## 发布建议

1. **版本管理** - 每次发布前更新版本号
2. **测试** - 在目标平台上测试安装包
3. **签名** - 生产环境建议使用代码签名证书
4. **自动更新** - 可以集成 electron-updater 实现自动更新功能

## 脚本说明

### 脚本说明

#### 打包命令（已默认启用 esbuild 优化）

现在 `npm run dist` 默认使用 esbuild bundle + node_modules 精简：

```bash
cd desk-chat
npm run dist          # 打包当前平台（esbuild bundle + prune + electron-builder）
npm run dist:mac      # macOS
npm run dist:win      # Windows
npm run dist:linux    # Linux
```

#### 辅助命令

- `npm run bundle` - 手动运行 esbuild 打包服务端
- `npm run prune` - 手动精简 node_modules（仅保留 native 模块）
- `npm run pack:mac` - macOS 打包 + 压缩为 zip
- `npm run pack:win` - Windows 打包 + 压缩为 zip

#### 开发命令

- `npm run start` - 开发模式启动（tsx 热重载）
- `npm run start:prod` - 生产模式启动
- `npm run build:server` - 传统 TypeScript 编译（dev 用）

**实际效果：**

| 组件 | 优化前 | 优化后 | 节省 |
|------|--------|--------|------|
| server/node_modules | ~294 MB | ~16 MB | **~278 MB (94%)** |
| server/dist（bundle） | ~5 MB | ~9 MB | +4 MB |
| **macOS DMG** | **~1.6 GB** | **~377 MB** | **~76%** |

### 分析脚本

- `npm run analyze:modules` - 查看 node_modules 中最大的 30 个包
- `npm run analyze:modules:size` - 查看 node_modules 总大小及各包大小

## node_modules 瘦身优化

### 问题

Electron 打包时，`server/node_modules` 会被完整拷贝到安装包中。node_modules 包含大量运行时不需要的文件：
- 类型定义（`@types/*`、`*.d.ts`）
- 文档（README、CHANGELOG、LICENSE 等）
- 源码映射（`*.map`）
- TypeScript 源码（`*.ts`）
- 测试文件
- 图片、字体等资源

### 优化方案

#### 方案一：electron-builder filter（自动过滤）

在 `package.json` 的 `build.extraResources` 中已配置 filter 规则，electron-builder 打包时会自动排除以下文件：
- `@types/` 目录
- `*.d.ts`、`*.map`、`*.ts` 文件
- README、CHANGELOG、LICENSE 等文档
- test、tests、__tests__、examples 等目录
- 图片、字体等资源文件

**优点**：无需额外步骤，直接运行 `npm run dist:mac` 即可生效
**缺点**：electron-builder 的 filter 匹配可能不完全，部分文件仍可能被打包

#### 方案二：clean-node-modules 脚本（推荐）

运行 `node script/clean-node-modules.js` 直接删除 node_modules 中的无用文件。

**优点**：彻底清理，效果最好
**缺点**：会修改 node_modules，下次 `npm install` 后需要重新运行

#### 方案三：组合使用（最佳实践）

使用优化打包脚本 `npm run dist:mac:optimized`，流程为：
1. 构建服务器代码（`npm run build:server`）
2. 运行瘦身脚本（`node script/clean-node-modules.js`）
3. 执行 electron-builder 打包（含 filter 规则）

### 预期效果

根据项目依赖情况，优化后可减少 30%~50% 的 node_modules 体积：

| 项目 | 优化前 | 优化后 | 节省 |
|------|--------|--------|------|
| node_modules | ~300MB | ~150-200MB | ~30-50% |
| 最终安装包 | ~200MB | ~120-150MB | ~30-40% |

### 注意事项

1. **瘦身后不要运行 `npm install`**，否则会重新下载完整依赖
2. 如果打包后运行出错，检查是否误删了必要的运行时文件
3. `sqlite3` 等 native 模块的二进制文件不会被删除
4. 建议在 CI/CD 流程中使用优化脚本

选择合适的脚本根据你的需求进行打包。

