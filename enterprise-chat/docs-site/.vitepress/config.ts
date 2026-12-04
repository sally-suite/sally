import { execSync } from 'node:child_process';
import { defineConfig } from 'vitepress';

/** VitePress lastUpdated shells out to git; skip when git or .git is unavailable (e.g. Docker build context). */
function gitLastUpdatedEnabled(): boolean {
  try {
    execSync('git --version', { stdio: 'ignore' });
    execSync('git rev-parse --git-dir', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

export default defineConfig({
  title: 'Sally Enterprise',
  description: 'Sally 企业版私有部署 — 部署、运维与使用文档',
  lang: 'zh-CN',
  base: '/docs/',
  outDir: '../server/public/docs',
  cleanUrls: true,
  srcExclude: ['README.md'],
  lastUpdated: gitLastUpdatedEnabled(),
  head: [['meta', { name: 'theme-color', content: '#6c58e8' }]],
  themeConfig: {
    nav: [
      { text: '指南', link: '/guide/overview' },
      { text: '部署', link: '/guide/deployment' },
      { text: '集成', link: '/integrations/onlyoffice' },
      { text: '访问入口', link: '/guide/portal' },
    ],
    sidebar: [
      {
        text: '开始使用',
        items: [
          { text: '产品概览', link: '/guide/overview' },
          { text: '访问入口', link: '/guide/portal' },
        ],
      },
      {
        text: '部署与运维',
        items: [
          { text: '部署方式', link: '/guide/deployment' },
          { text: '环境变量', link: '/guide/env' },
          { text: '健康检查与排障', link: '/guide/troubleshooting' },
        ],
      },
      {
        text: '使用',
        items: [
          { text: '管理后台', link: '/guide/admin' },
          { text: '用户工作台', link: '/guide/workspace' },
          { text: '移动端与桌面中继', link: '/guide/mobile-relay' },
        ],
      },
      {
        text: '集成',
        items: [
          { text: 'OnlyOffice', link: '/integrations/onlyoffice' },
          { text: 'Agent 权限模式', link: '/integrations/agent-permissions' },
        ],
      },
    ],
    socialLinks: [],
    docFooter: { prev: '上一页', next: '下一页' },
    outline: { label: '本页目录' },
    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '文档菜单',
    darkModeSwitchLabel: '主题',
    lightModeSwitchTitle: '切换到浅色',
    darkModeSwitchTitle: '切换到深色',
  },
});