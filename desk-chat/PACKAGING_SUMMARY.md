# Electron 应用 Node 环境打包解决方案

## 问题描述

打包后的 Electron 应用运行时出现错误：

```
npm not found: Command failed: /Applications/Sally.app/Contents/Resources/node/node-v20.19.3-darwin-arm64/bin/pm --version env: node: No such file or directory
```

## 问题分析

1. **路径错误**：错误信息显示的是`pm`而不是`npm`，可能是路径截断或拷贝错误
2. **环境变量问题**：`env: node: No such file or directory`说明 node 可执行文件路径不在环境变量中
3. **打包配置问题**：node 环境没有正确打包到应用中

## 解决方案

### 1. 修复 package.json 配置

确保 node 环境作为 extraResources 正确打包：

```json
{
  "build": {
    "extraResources": [
      {
        "from": "server",
        "to": "server",
        "filter": ["**/*"]
      },
      {
        "from": "node",
        "to": "node",
        "filter": ["**/*"]
      }
    ]
  }
}
```

### 2. 修复 npm-utils.js 路径处理

主要修改：

- 简化路径逻辑，只使用 extraResources 路径
- 改进 npm 可用性检查，使用打包的 node 来执行 npm
- 添加更好的错误处理和回退机制

关键函数：

```javascript
function getBundledNodePath() {
  if (app && app.isPackaged) {
    // 打包后的应用，node目录作为extraResources直接放在Resources下
    return path.join(
      process.resourcesPath,
      'node',
      'node-v20.19.3-darwin-arm64',
      'bin'
    );
  } else {
    // 开发环境
    return path.join(
      __dirname,
      '..',
      'node',
      'node-v20.19.3-darwin-arm64',
      'bin'
    );
  }
}

function checkNpmAvailable(logMessage) {
  // 使用打包的node来执行npm检查
  if (fs.existsSync(bundledNodeExecutable) && fs.existsSync(npmPath)) {
    exec(
      bundledNodeExecutable + ' "' + absoluteNpmPath + '" --version',
      callback
    );
  }
}
```

### 3. 修复 server-manager.js 执行逻辑

主要修改：

- 确保 npm 路径是绝对路径
- 使用打包的 node 来执行 npm 脚本
- 正确设置环境变量 PATH

关键代码：

```javascript
if (fs.existsSync(bundledNodeExecutable)) {
  // 确保npm路径是绝对路径
  var absoluteNpmPath = path.isAbsolute(npmPath)
    ? npmPath
    : path.resolve(npmPath);

  // 使用打包的node来执行npm脚本
  nextProcess = spawn(
    bundledNodeExecutable,
    [absoluteNpmPath, 'run', command],
    {
      cwd: serverPath,
      stdio: 'pipe',
      shell: false,
      detached: false,
      env: env,
    }
  );
}
```

### 4. 环境变量配置

确保 PATH 包含打包的 node 路径：

```javascript
if (process.platform === 'darwin') {
  env.PATH = [
    bundledNodePath,
    '/usr/local/bin',
    '/opt/homebrew/bin',
    '/usr/bin',
    '/bin',
    process.env.PATH,
  ].join(':');
}
```

## 测试验证

### 开发环境测试

运行测试脚本验证 node 环境：

```bash
cd desk-chat && node test-node-bundling.js
```

### 打包后测试

1. 重新打包应用：`npm run build:mac`
2. 安装并运行应用
3. 检查日志确认 node 和 npm 路径正确

## 关键要点

1. **不使用 asarUnpack**：node 环境应该作为 extraResources 打包，不需要 asarUnpack
2. **绝对路径**：确保所有路径都是绝对路径，避免相对路径问题
3. **环境变量**：正确设置 PATH 环境变量包含打包的 node 路径
4. **错误处理**：添加回退机制，如果打包的 node 不可用则使用系统 node
5. **路径验证**：在使用前验证所有路径和可执行文件是否存在

## 文件修改清单

- ✅ `package.json` - 修复 extraResources 配置
- ✅ `modules/npm-utils.js` - 修复路径处理和 npm 检查逻辑
- ✅ `modules/server-manager.js` - 修复 node 执行逻辑
- ✅ `test-node-bundling.js` - 添加测试脚本

## 下一步

1. 重新打包应用
2. 测试打包后的应用是否能正确启动 node 服务
3. 如果仍有问题，检查具体的错误日志进行进一步调试
