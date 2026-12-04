# 访问入口

企业服对外通常只暴露一个站点地址（例如 `https://chat.example.com` 或内网 `http://192.168.x.x:3000`）。各入口职责如下。

## 从浏览器打开

<div class="vp-raw">

<table>
  <tr>
    <th>入口</th>
    <th>路径</th>
    <th>适合谁</th>
  </tr>
  <tr>
    <td>产品首页</td>
    <td><a href="/">/</a></td>
    <td>首次了解产品、选择进入工作台或后台</td>
  </tr>
  <tr>
    <td>使用文档</td>
    <td><a href="/docs/">/docs/</a></td>
    <td>部署、排障、集成说明（无需登录）</td>
  </tr>
  <tr>
    <td>用户工作台</td>
    <td><a href="/chat">/chat</a></td>
    <td>员工日常对话、项目、Agent</td>
  </tr>
  <tr>
    <td>管理后台</td>
    <td><a href="/admin">/admin</a></td>
    <td>管理员：用户、模型、站点、审计等</td>
  </tr>
</table>

</div>

::: warning 链接说明
上表使用**站点根路径**（不含 `/docs` 前缀）。从文档页点击时会跳到同一主机的对应功能。
:::

## 初始管理员

首次部署由 `.env` 中的 `ADMIN_EMAILS` / `ADMIN_PASSWORD` 创建（见 [部署方式](./deployment)）。登录后台后可创建员工账号、或开启 `ENABLE_REGIST` 开放注册。