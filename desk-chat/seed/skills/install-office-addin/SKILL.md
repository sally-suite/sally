---
name: office-addin-installer
description: |
  安装 Office Web Add-in 的完整流程技能，包括：从本地服务器下载并安装根证书到系统受信任目录、将 manifest 注册到 Office 受信任目录。
  适用于开发环境本地安装场景，服务器同时提供 HTTP（证书/manifest 下载）和 HTTPS（Add-in 运行时）端口。
  当用户提到"安装 Office 插件"、"安装 web addin"、"注册 manifest"、"安装开发证书"、"office add-in 本地安装"时，必须使用此 skill。
  支持 macOS（osascript 弹窗提权）和 Windows（UAC 弹窗提权）双平台自动安装，以及 Web 管理页面链接引导 Fallback 模式。
---

# Office Web Add-in 本地安装 Skill

## 背景与架构

典型的本地开发服务器结构：

```
http://localhost:5893/certificates/rootCA.crt          ← 根证书下载（HTTP，安装用）
http://localhost:5893/api/manifest/office-addin.xml     ← manifest XML 下载（HTTP，注册用）
https://localhost:5894/...              ← Add-in 运行时（HTTPS，manifest 内引用）
```

**安装流程分两步：**
1. 下载并安装根证书 → 让系统信任 HTTPS 服务
2. 下载 manifest → 注册到 Office 受信任目录

---

## 自动安装模式（推荐）

优先调用 API `POST /api/office-addin/install` 自动完成安装。
支持 macOS 和 Windows 双平台。

**参数：**

| 参数 | 默认值 | 说明 |
|------|--------|------|
| `certUrl` | `http://localhost:{PORT}/certificates/rootCA.crt` | 证书下载地址（PORT 默认 5893） |
| `manifestUrl` | `http://localhost:{PORT}/api/manifest/office-addin.xml` | manifest 下载地址（PORT 默认 5893） |
| `addinName` | `SallySuite` | 插件名称，用于显示 |

**流程：**

```
调用 API → 服务端下载证书 → osascript 弹窗提权 → security add-trusted-cert
        → 下载 manifest → 复制到 Office wef/ 目录 → 返回安装结果
```

**提权方式：**
- **macOS**：通过 `osascript` 调用原生授权对话框（支持 Touch ID / 密码），用户无需手动在终端输入 sudo 密码
- **Windows**：通过 `PowerShell Start-Process -Verb RunAs` 触发 UAC 弹窗，用户点击"是"即可提权

**前置校验：** 调用前可先调用 `GET /api/office-addin/status` 检测系统中是否已安装 Office 应用及当前平台。

---

## Fallback 模式

自动安装失败（如用户取消提权、非 macOS 平台）时，退回到链接引导安装方式。

### 链接引导安装

给用户提供安装页面链接，让用户通过浏览器访问管理页面手动安装。

**链接格式：**
```
http://localhost:{PORT}/#/admin/add-in-office（PORT 默认 5893）
```

用户打开该页面后，页面提供：
- 一键安装按钮（自动尝试安装证书 + 注册 manifest，同 `POST /api/office-addin/install` 功能）
- 手动安装引导（下载证书、下载 manifest、按操作系统逐步操作）

**适用场景：** 自动安装 API 调用失败，但用户可以通过浏览器访问 Web 管理界面。

---

## 输出格式

### 自动安装模式

```
## 安装结果

✅ 安装完成！
- 根证书已安装/已存在
- manifest 已注册到 Word / Excel / PowerPoint / Outlook

## 完成后
1. 重启 Office 应用
2. 插入 → [macOS: 开发人员加载项 / Windows: 我的加载项 → 共享文件夹]
3. 找到 <ADDIN_NAME> 并点击添加
```

### 链接引导模式

```
## 手动安装方式
请通过浏览器访问以下地址打开安装管理页面：
http://localhost:{PORT}/#/admin/add-in-office（PORT 默认 5893）

页面提供一键安装及详细手动引导步骤。

## 安装完成后
1. 重启 Office 应用
2. 插入 → 我的加载项 → [Windows: 共享文件夹 / macOS: 开发人员加载项]
3. 找到 <ADDIN_NAME> 并点击添加
```

