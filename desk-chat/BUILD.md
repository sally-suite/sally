# Electron 应用打包指南

本文档说明如何将 Sally Desktop Chat 应用打包为可分发的安装包。

## 前置要求

1. **Node.js 和 npm** - 确保已安装 Node.js (推荐 v16 或更高版本)
2. **依赖安装** - 运行 `npm install` 安装所有依赖
3. **服务器构建** - 确保 server 目录下的 Next.js 应用已构建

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

- `Sally Desktop Chat-1.0.0.dmg` - DMG 安装包
- `Sally Desktop Chat-1.0.0-mac.zip` - ZIP 压缩包

### Windows

- `Sally Desktop Chat Setup 1.0.0.exe` - NSIS 安装程序
- `Sally Desktop Chat 1.0.0.exe` - 便携版

### Linux

- `Sally Desktop Chat-1.0.0.AppImage` - AppImage 格式
- `sally_1.0.0_amd64.deb` - Debian 包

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
- 确保 server 目录下的应用已构建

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

- `npm run build:server` - 仅构建服务器端代码
- `npm run prebuild` - 预构建步骤（构建服务器）
- `npm run build` - 仅打包，不构建服务器
- `npm run dist` - 完整流程：构建 + 打包
- `npm run dist:win/mac/linux` - 特定平台的完整流程

选择合适的脚本根据你的需求进行打包。
