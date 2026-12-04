# Agent 权限模式

企业版工作区支持三档 **Permission Mode**（与桌面端一致）：

| 模式 | 行为 |
| --- | --- |
| `read-only` | 只读，不执行写操作 |
| `workspace-write` | 项目目录内写操作；shell 需逐条审批 |
| `full-access` | 尽量少审批；**服务端有额外约束** |

选择保存在浏览器 localStorage，每次 Agent 运行随请求发送 `permissionMode`。

## full-access 放行条件

须**同时**满足：

1. 环境变量 `SHELL_ALLOW_FULL_ACCESS=true`（默认关闭）
2. **Landlock** 可用（Linux 内核 ≥ 5.13；容器内可运行 `landlock-exec --probe`）

否则服务端自动降级为 `workspace-write`，不影响正常使用。

## 运维建议

- 生产环境保持 `SHELL_ALLOW_FULL_ACCESS` 关闭，除非明确需要并在 Linux 上验证 Landlock。
- `SHELL_LANDLOCK=off` 可强制关闭沙箱（full-access 会随之降级）。
- 文件类工具本身限制在项目根目录；风险主要在 shell 命令，勿仅靠黑名单拦截。

::: tip 员工文档
可在本页补充企业内「哪些场景允许 workspace-write」等制度说明，随 `docs-site` 一起构建发布。
:::