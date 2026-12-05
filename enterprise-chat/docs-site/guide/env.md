# 环境变量

`.env` 由 `.env.example` 复制而来，核心项如下。

## 必填（生产）

| 变量 | 说明 |
| --- | --- |
| `POSTGRES_PASSWORD` | 数据库密码 |
| `JWT_SECRET` | JWT 签名密钥 |
| `ADMIN_EMAILS` | 初始管理员邮箱 |
| `ADMIN_PASSWORD` | 初始管理员密码 |

## 常用可选项

| 变量 | 说明 |
| --- | --- |
| `PORT` | 对外端口（经 nginx 时映射宿主机端口） |
| `DOMAIN_NAME` | 站点对外 URL，插件 manifest 等会引用 |
| `ENABLE_REGIST` | 是否开放用户自助注册 |
| `DATA_DIR` | 上传 / 项目 / 技能等数据目录 |
| `ONLYOFFICE_*` | Document Server 与 JWT，见 OnlyOffice 文档 |
| `SHELL_ALLOW_FULL_ACCESS` | 是否允许 Agent shell `full-access`（默认关） |

各家 LLM 的 `OPENAI_*`、`DEEPSEEK_*` 等可在环境或管理后台配置。

::: tip
完整列表以仓库 `enterprise-chat/.env.example` 为准；发版时与交付包内 `release/.env.example` 对齐。
:::