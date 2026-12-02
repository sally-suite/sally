# Sally Enterprise 离线私有化部署手册

[English](README.en.md) | **简体中文**

面向**内网 / 离线**服务器的部署说明。客户服务器只需安装 Docker，全程无需联网，不接触源码。

> 在线 Docker（能拉镜像、有源码或 `SALLY_IMAGE`）请参阅上级目录 **[../README.md](../README.md)** 中的「部署指南」；本文档专注**纯离线 tar 包**安装。

## 一、交付物清单

```
sally-enterprise-release/
├── images/                    # ← 需要发布方按“第二部分”放入镜像 tar（共 4 个）
│   ├── sally-enterprise-vX.X.X.tar        # app 镜像（docker save）
│   ├── postgres-16-alpine.tar             # db 镜像（docker save）
│   ├── redis-7-alpine.tar                 # Redis（agent-loop / 多副本状态）
│   └── onlyoffice-documentserver-de.tar   # OnlyOffice Document Server（DE）
├── docker-compose.yml         # 编排（app + postgres + redis + onlyoffice；pull_policy: never）
├── lib-offline.sh               # 离线镜像校验（install / build 共用）
├── .env.example               # 配置模板（首次安装自动生成 .env）
├── install.sh                 # 一键安装
├── upgrade.sh                 # 版本升级
├── backup.sh                  # 数据备份
├── uninstall.sh               # 卸载
└── README.md                  # 本手册
```

> 注：`build.sh` 是**发布方**打包脚本，仅留在构建机上，随 release 一并交付也无害，
> 但客户侧安装不需要它。

**客户环境要求**：已安装 Docker（含 docker compose v2，`docker compose version` 可执行）。
硬件建议：4 核 CPU / 8 GB 内存 / 40 GB 磁盘起步（含 OnlyOffice；具体按并发量上浮）。

---

## 二、发布方：如何导出离线镜像 tar

在**有网络的构建机**上执行（客户服务器不需要做这一步）。

### 方式一（推荐）：一键打包脚本

```bash
cd enterprise-chat/release
./build.sh 1.0.0                    # 默认构建 x86_64 (linux/amd64)
# 若客户是 arm64 服务器：
PLATFORM=linux/arm64 ./build.sh 1.0.0
```

在 monorepo 根目录也可执行：`cd enterprise-chat && npm run build:amd64`（构建 app 并导出 **4 个** 镜像 tar 到 `release/images/`，再打成 `sally-enterprise-release-v*.tar.gz`）。

发布前请确保已将 **sally-chat 等企业前端** 构建产物放入 `enterprise-chat/server/public/`（再执行打包，app 镜像会 COPY 该目录）。

脚本会自动完成：构建 app 镜像（打 `sally-enterprise:latest` tag）→ 导出 app + postgres + redis + OnlyOffice **四个** tar 到 `release/images/`（缺一会打包失败）。

### 方式二：手动执行

```bash
# 1) 构建镜像（上下文为 monorepo 根目录 mate-chat，与 docker-compose.yml 一致）。
#    注意：必须用 :latest 打 tag，与 docker-compose.yml 的 image 一致，
#    否则客户离线加载后 docker compose 找不到镜像会安装失败。
cd /path/to/mate-chat
#    x86_64 服务器：
docker build --platform=linux/amd64 -f enterprise-chat/Dockerfile -t sally-enterprise:latest .
#    arm64 服务器：
docker build --platform=linux/arm64 -f enterprise-chat/Dockerfile -t sally-enterprise:latest .

# 2) 可选：额外保留一个带版本的参考 tag（不影响 compose）
docker tag sally-enterprise:latest sally-enterprise:v1.0.0

# 3) 导出四个镜像（app 导出 latest 即可，文件名里体现版本）：
docker save -o release/images/sally-enterprise-v1.0.0.tar sally-enterprise:latest
docker pull --platform=linux/amd64 postgres:16-alpine
docker save -o release/images/postgres-16-alpine.tar postgres:16-alpine
docker pull --platform=linux/amd64 redis:7-alpine
docker save -o release/images/redis-7-alpine.tar redis:7-alpine
docker pull --platform=linux/amd64 onlyoffice/documentserver-de:latest
docker save -o release/images/onlyoffice-documentserver-de.tar onlyoffice/documentserver-de:latest
```

> **纯内网客户**：交付前确认 `images/` 下四个 tar 齐全；`./install.sh` 会校验并在 `docker compose up` 时使用 `--pull never`，compose 内各服务也设置了 `pull_policy: never`，避免尝试访问 Registry。无需把 Nginx 打进包（单实例直连端口；HTTPS 用客户自备反代即可）。

> ⚠️ **架构务必一致**：客户服务器是 x86_64（最常见）就用 `--platform=linux/amd64`。
> 若你在 Apple Silicon 上构建，默认产物是 arm64，直接拷给 x86 服务器会无法运行。
> 确认架构：`uname -m`（x86_64 / aarch64）。
>
> ⚠️ **tag 务必为 `:latest`**：`docker-compose.yml` 里 app 服务写的是
> `image: sally-enterprise:latest`。如果导出成 `v1.0.0` 等其它 tag，
> 客户 `install.sh`/`upgrade.sh` 执行 `docker compose up -d` 时会因找不到
> `latest` 镜像而报错（release 目录又没有源码可构建）。

---

## 三、安装（客户操作）

把整个 `sally-enterprise-release/` 目录拷到服务器（U 盘 / 内网共享均可），然后：

```bash
cd sally-enterprise-release
chmod +x *.sh
./install.sh
```

脚本会自动完成：检测 Docker → 校验四个镜像 tar → `docker load` → 校验本地镜像 tag → 生成 `.env`（**交互式终端会提示设置管理员密码**；数据库密码可指定或回车自动生成；JWT 类密钥自动生成）→ `docker compose up -d --pull never` → 健康检查。

非交互环境（如 `curl | bash`、CI）可设 `INSTALL_NONINTERACTIVE=1` 或 `INSTALL_AUTO_PASSWORDS=1` 跳过提问，全部使用随机密码。

完成后访问：
- 聊天应用：`http://<服务器内网IP>:3000`
- 管理后台：`http://<服务器内网IP>:3000/admin`
- OnlyOffice 欢迎页：`http://<服务器内网IP>:8000/welcome/`（端口见 `.env` 的 `ONLYOFFICE_PORT`）
- 管理员邮箱见 `.env` 的 `ADMIN_EMAILS`（默认 `admin@example.com`）；首次安装时交互式输入的管理员密码写入 `ADMIN_PASSWORD`

**OnlyOffice 在线编辑**：将 `.env` 中的 `ONLYOFFICE_URL` 改为用户浏览器可访问的 Document Server 地址（例如 `http://<内网IP>:8000`，不要尾斜杠），与 `DOMAIN_NAME`（Sally 站点）区分端口即可。离线包默认内置**开源社区版** Document Server；若改用开发者版需 **license.lic**（见 `enterprise-chat/docs/ONLYOFFICE-DOCKER.md`）。

### 安装前可自定义（可选）
编辑 `.env` 后再运行（或首次运行后编辑 `.env` 再 `docker compose up -d`）：
| 变量 | 说明 |
|---|---|
| `PORT` | 对外端口（默认 3000） |
| `ADMIN_EMAILS` | 管理员邮箱，多个用英文逗号 |
| `ENABLE_REGIST` | 是否开放用户自助注册（true/false） |
| `DOMAIN_NAME` | Sally 部署后访问地址 |
| `ONLYOFFICE_URL` | 浏览器加载 OnlyOffice 脚本的地址（通常 `http://<IP>:8000`） |
| `ONLYOFFICE_PORT` | Document Server 对外端口（默认 8000） |
| `SITE_NAME` | 站点名称 |
| `POSTGRES_USER` / `POSTGRES_DATABASE` | 数据库账号/库名（需在首次启动前改） |

> 注意：`POSTGRES_USER` / `POSTGRES_DATABASE` 必须在**首次建库前**确定，中途修改会导致连不上库。

---

## 四、升级

```bash
# 方式一：新版本镜像 tar 已放入 images/ 目录
./upgrade.sh

# 方式二：手动指定镜像 tar 路径
./upgrade.sh /path/to/sally-enterprise-v1.1.0.tar
```

升级会重建容器，**数据保存在卷中，不丢失**。

> 若新版本改动了数据库表结构，请先做一次备份，并在升级前确认发布方提供了迁移步骤。

---

## 五、备份与恢复

```bash
./backup.sh          # 备份数据库 + app-data 卷，输出到 backups/<时间戳>/
                     # 默认保留最近 7 份，可用环境变量 KEEP=14 调整
```

恢复（示例）：
```bash
cd sally-enterprise-release
docker compose exec -T db psql -U sally sallysuite < backups/<时间戳>/db.sql
# app-data 卷恢复：将 app-data.tar.gz 解包回卷（需先停止 app 服务）
```

建议配置定时备份（cron 每天执行一次）：
```cron
0 2 * * * cd /opt/sally-enterprise-release && ./backup.sh >> backups/cron.log 2>&1
```

---

## 六、卸载

```bash
./uninstall.sh            # 停止容器，保留数据卷（可随时重新安装）
./uninstall.sh --purge    # 停止并删除所有数据卷（数据永久丢失！）
```

---

## 七、常见问题

1. **提示找不到 `docker compose`**：客户机 Docker 版本较旧，未装 compose 插件。请安装 Docker Compose v2 插件（离线可下载对应架构二进制放到 `/usr/local/lib/docker/cli-plugins/docker-compose` 并加执行权限）。
2. **提示缺少 redis / onlyoffice 镜像 tar**：交付包应是 **4 个** tar。请用最新 `npm run build` 重打离线包，或向发布方索取完整 `images/`。
3. **提示 `required variable ... is missing`**：`release/.env` 不存在或不完整，请重跑 `./install.sh`（会自动生成）或确认 `.env` 中 `POSTGRES_PASSWORD` / `JWT_SECRET` / `ADMIN_PASSWORD` 均有值。
4. **端口 3000 被占用**：改 `.env` 的 `PORT`（如 `PORT=8080`）后 `docker compose up -d`。
5. **容器一直重启 / 健康检查失败**：`docker compose logs app` / `docker compose logs db` 查看日志。
6. **聊天流式输出卡住（如需通过 Nginx 反代并开启 HTTPS）**：必须保留 `Upgrade`/`Connection` 头并关闭缓冲，参考：
   ```nginx
   location / {
       proxy_pass http://127.0.0.1:3000;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection "upgrade";
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_buffering off;
   }
   ```
