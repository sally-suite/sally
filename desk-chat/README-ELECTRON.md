# Desk Chat - Electron + Next.js 桌面应用

这是一个结合了 Electron 和 Next.js 的桌面应用项目。

## 项目结构

```
desk-chat/
├── index.js              # Electron 主进程入口文件
├── electron/             # Electron 相关文件
├── server/               # Next.js 服务器项目
└── package.json          # 主项目配置
```

## 工作原理

1. 当启动 Electron 应用时，主进程会自动启动 Next.js 服务器
2. Next.js 服务器运行在 `http://localhost:3000`
3. Electron 窗口加载 Next.js 应用的地址
4. 当关闭 Electron 应用时，Next.js 服务器也会被自动关闭

## 安装依赖

首先安装主项目依赖：

```bash
npm install
```

然后安装 Next.js 服务器依赖：

```bash
npm run install:server
```

## 开发模式启动

```bash
npm start
```

这将：

1. 启动 Next.js 开发服务器 (`npm run dev` 在 server 目录)
2. 启动 Electron 应用
3. 自动打开开发者工具

## 生产模式启动

首先构建 Next.js 应用：

```bash
npm run build:server
```

然后启动生产模式：

```bash
npm run start:prod
```

这将：

1. 启动 Next.js 生产服务器 (`npm run start` 在 server 目录)
2. 启动 Electron 应用

## 主要特性

- **自动服务器管理**: Electron 自动启动和关闭 Next.js 服务器
- **错误处理**: 如果 Next.js 服务器启动失败，会显示错误页面
- **进程清理**: 应用关闭时自动清理 Next.js 进程
- **超时保护**: 30 秒启动超时保护，避免无限等待

## 配置说明

### 端口配置

- Next.js 服务器默认运行在端口 3000
- 可以在 `index.js` 中修改 `NEXT_PORT` 常量来更改端口

### 窗口配置

- 默认窗口大小: 1200x800
- 开发模式下自动打开开发者工具
- 可以在 `createWindow` 函数中修改窗口配置

## 故障排除

### Next.js 服务器启动失败

1. 检查 server 目录下的依赖是否已安装
2. 检查端口 3000 是否被占用
3. 查看控制台输出的错误信息

### Electron 应用无法加载页面

1. 确认 Next.js 服务器已成功启动
2. 检查网络连接
3. 查看 Electron 控制台的错误信息

## 开发建议

1. 在开发 Next.js 应用时，可以单独在 server 目录运行 `npm run dev`
2. Electron 相关的修改需要重启整个应用
3. Next.js 的热重载功能在 Electron 中正常工作
