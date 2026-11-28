/**
 * 移动端站点配置（webpack.mobile*.config.js 的 `.mobile` 变体）。
 *
 * 与 site.enter.ts 的本质差别：enter 的地址来自服务端注入的 window.SERVER_URL
 * （同源部署），而移动端跑在 Capacitor WebView 里，页面源是 capacitor://localhost，
 * **没有同源后端**，所以地址必须来自「当前激活的企业端 Profile」。
 *
 * 这里仍然是 import 期求值的常量 —— 这正是「切换 Profile 必须 location.reload()」
 * 的原因：不重载就无法让下面这批 const 指向新企业端。任何「改激活态但不重载」的
 * 代码路径都不允许出现。
 */
import {
    adoptGlobalToken,
    ensureDefaultProfile,
    getActiveBaseUrl,
    getActiveProfileId,
    mirrorToken,
    reconcileProjectProfile,
} from 'chat-list/service/server-profiles';

// 初始化顺序固定：保证有默认 Profile → 收编登录页写下的全局 token
// → 镜像回全局 → 校验 current_project 归属，全部完成后才读取 SHEET_CHAT_SITE。
ensureDefaultProfile();
// 标准登录页只写全局 user-token、不感知 Profile；不收编的话刷新即被当成未登录。
// 必须放在 mirrorToken 之前（mirror 会用 Profile 名下的值覆盖全局），
// 且**绝不能**挪进 mirrorToken 内部：switchProfile 是先写激活态再 mirror 的，
// 内置收编会把上一个企业的 token 误认领到新建激活项名下。
adoptGlobalToken(getActiveProfileId());
mirrorToken(getActiveProfileId());
reconcileProjectProfile();

const SERVER_URL = getActiveBaseUrl();

export const SHEET_CHAT_SITE = SERVER_URL;

export const MCP_GATEWAY_URL = `${SERVER_URL}/api/mcp-gateway`;

export const SHEET_CHAT_API_KEY = '';

export const SHOW_PRIVATE_STATE = false;

export const PYODIDE_URL = `${SERVER_URL}/lib/pyodide/pyodide.js`;
export const FONT_URL = SERVER_URL || '';
export const OFFICIAL_URL = SERVER_URL || 'https://www.sally.bot';
