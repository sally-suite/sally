# Desk Chat 模块化结构

本目录包含了从原始 `index.js` 文件拆分出来的 ES5 模块，按功能进行了合理的分离。

## 模块结构

### 1. logger.js - 日志记录模块

- **功能**: 处理应用程序的日志记录、消息管理和加载页面更新
- **主要函数**:
  - `logMessage(level, message, error)` - 记录日志消息
  - `setMainWindow(window)` - 设置主窗口引用
  - `updateLoadingPage()` - 更新加载页面状态
  - `writeToLogFile(logEntry, error)` - 写入日志文件

### 2. npm-utils.js - NPM 工具模块

- **功能**: 处理 npm 相关的操作和路径检测
- **主要函数**:
  - `getNpmPath()` - 获取正确的 npm 路径
  - `checkNpmAvailable(logMessage)` - 检查 npm 是否可用

### 3. security.js - 安全策略模块

- **功能**: 设置 Electron 应用的安全策略
- **主要函数**:
  - `setupSecurity(logMessage)` - 配置证书验证和权限策略

### 4. port-utils.js - 端口管理模块

- **功能**: 处理端口检测和清理
- **主要函数**:
  - `isPortInUse(port)` - 检查端口是否被占用
  - `killPortProcess(port, logMessage)` - 强制清理端口进程

### 5. server-manager.js - 服务器管理模块

- **功能**: 管理 Next.js 服务器的启动、监控和清理
- **主要函数**:
  - `startNextServer(logMessage, npmUtils, portUtils)` - 启动服务器
  - `checkServerReady(logMessage, maxRetries, useHttp)` - 检查服务器状态
  - `cleanup(logMessage, portUtils)` - 清理服务器资源
  - `getServerPath(logMessage)` - 获取服务器路径

### 6. window-manager.js - 窗口管理模块

- **功能**: 管理 Electron 主窗口和加载页面
- **主要函数**:
  - `createWindow(logMessage, serverManager, logger)` - 创建主窗口
  - `createLoadingPage(startTime, loadingMessages)` - 创建加载页面
  - `getMainWindow()` - 获取主窗口引用

### 7. menu.js - 应用菜单模块

- **功能**: 创建和管理应用程序菜单
- **主要函数**:
  - `createMenu(logMessage, windowManager, serverManager, portUtils)` - 创建应用菜单

### 8. health-check.js - 健康检查模块

- **功能**: 定期检查服务器健康状态
- **主要函数**:
  - `startHealthCheck(logMessage, windowManager, serverManager, portUtils)` - 启动健康检查
  - `stopHealthCheck(logMessage)` - 停止健康检查
  - `getHealthCheckStatus()` - 获取健康检查状态

### 9. main.js - 主入口模块

- **功能**: 整合所有模块，处理应用程序生命周期
- **主要功能**:
  - 引入和协调所有其他模块
  - 处理应用程序启动和关闭
  - 管理全局事件监听器

## 模块依赖关系

```
main.js (主入口)
├── logger.js (日志记录)
├── npm-utils.js (NPM 工具)
├── security.js (安全策略)
├── port-utils.js (端口管理)
├── server-manager.js (服务器管理)
│   ├── 依赖: npm-utils.js
│   └── 依赖: port-utils.js
├── window-manager.js (窗口管理)
│   ├── 依赖: logger.js
│   └── 依赖: server-manager.js
├── menu.js (应用菜单)
│   ├── 依赖: window-manager.js
│   ├── 依赖: server-manager.js
│   └── 依赖: port-utils.js
└── health-check.js (健康检查)
    ├── 依赖: window-manager.js
    ├── 依赖: server-manager.js
    └── 依赖: port-utils.js
```

## 使用方式

原始的 `index.js` 文件现在只是一个简单的入口点，直接引用 `modules/main.js`：

```javascript
// 新的模块化入口文件
require('./modules/main');
```

## 优势

1. **模块化**: 每个模块负责特定的功能，便于维护和测试
2. **可重用性**: 模块可以在其他项目中重复使用
3. **可读性**: 代码结构更清晰，易于理解
4. **可维护性**: 修改某个功能时只需要关注对应的模块
5. **ES5 兼容**: 使用传统的 ES5 语法，确保兼容性

## 备份

原始的 `index.js` 文件已备份为 `index.original.js`，如需回滚可以使用备份文件。
