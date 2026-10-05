// ─────────────────────────────────────────────
// Server-side i18n for office-addin / wps-addin
// Supports: zh-CN (default), en-US
// ─────────────────────────────────────────────

type Lang = 'zh-CN' | 'en-US';

const messages: Record<Lang, Record<string, string>> = {
  'zh-CN': {
    // ── Generic ──
    unauthorized: '未授权',

    // ── Certificate download ──
    cert_download_failed: '下载证书失败：{error}',

    // ── Certificate install ──
    cert_install_failed: '证书安装失败：{error}',

    // ── Manifest download ──
    manifest_download_failed: '下载 manifest 失败：{error}',

    // ── Manifest register ──
    manifest_register_failed: '注册 manifest 失败：{error}',

    // ── Unsupported platform ──
    platform_unsupported: '当前平台不支持自动安装证书，请使用生成的脚本手动安装。',

    // ── Cert status labels ──
    cert_already_installed: '已存在（跳过）',
    cert_installed: '已安装',
    cert_installing: '正在安装',
    cert_unknown: '未知',

    // ── Terminal fallback message ──
    terminal_fallback_msg: '已打开终端窗口，请在终端中输入密码完成证书安装。',

    // ── Manual steps hint ──
    manual_steps_header: '如果加载项未自动出现，请按以下步骤手动添加（仅首次需要）：',
    manual_step_1: '完全关闭 Word（任务管理器确认无 WINWORD.EXE 进程）',
    manual_step_2: '重新打开 Word',
    manual_step_3: '文件 → 选项 → 信任中心 → 信任中心设置',
    manual_step_4: '点击左侧「受信任的加载项目录」',
    manual_step_5: '在「目录 URL」输入框中粘贴以下路径，点击「添加目录」：',
    manual_step_6: '在列表中找到该目录，勾选「显示在菜单中」',
    manual_step_7: '点击「确定」，再次完全重启 Word',
    manual_step_8_fn: '文件 → 加载项 → 更多加载项 → 我的加载项 → 共享文件夹 → 找到「{addinName}」并点击添加',

    // ── Usage hint ──
    usage_hint_mac: '重启 Office 应用后，点击「加载项」→「开发人员加载项」即可找到加载项。',
    usage_hint_win_fn: `重启 Word 后，点击「加载项」→ 「更多加载项」→「我的加载项」→「共享文件夹」，找到「{addinName}」并添加。`,

    // ── Install summary ──
    install_header: '✅ 安装完成！',
    install_cert_line: '根证书：{certStatus}',
    install_share_line: '共享路径：{uncPath}',
    install_no_office: '⚠️ 未检测到 Office 应用。请确认已安装 Office 后重试。',

    // ── Uninstall ──
    uninstall_failed: '卸载失败：{error}',
    uninstall_unsupported: '当前平台不支持自动卸载，请手动删除 manifest 文件及注册表项。',
    uninstall_success: '✅ 卸载完成！',
    uninstall_hint_mac: '重启 Office 应用后生效。',
    uninstall_hint_win: '重启 Word 后加载项将不再出现在共享文件夹中。',

    // ── WPS add-in ──
    wps_platform_unsupported: '当前平台不支持自动安装，请使用页面中的手动脚本完成安装。',
    wps_install_failed: 'WPS 插件安装失败：{error}',
    wps_install_success: '✅ WPS 插件安装完成！请重新启动 WPS Office，稍等片刻后将出现 Sally 工具栏。',
    wps_not_found: '未找到 WPS Office 安装目录，请确认 WPS Office 已安装。您也可以使用页面中的手动脚本完成安装。',
    wps_uninstall_success: '✅ WPS 插件卸载完成！请重新启动 WPS Office 使更改生效。',
    wps_uninstall_failed: 'WPS 插件卸载失败：{error}',
    wps2019_install_failed: 'WPS 2019+ 插件安装失败：{error}',
    wps2019_install_success: '✅ WPS 2019+ 插件安装完成！请重新启动 WPS Office，稍等片刻后将出现 Sally 工具栏。',
  },

  'en-US': {
    // ── Generic ──
    unauthorized: 'Unauthorized',

    // ── Certificate download ──
    cert_download_failed: 'Certificate download failed: {error}',

    // ── Certificate install ──
    cert_install_failed: 'Certificate installation failed: {error}',

    // ── Manifest download ──
    manifest_download_failed: 'Manifest download failed: {error}',

    // ── Manifest register ──
    manifest_register_failed: 'Failed to register manifest: {error}',

    // ── Unsupported platform ──
    platform_unsupported: 'Certificate auto-installation is not supported on this platform. Please use the generated scripts to install manually.',

    // ── Cert status labels ──
    cert_already_installed: 'Already installed (skipped)',
    cert_installed: 'Installed',
    cert_installing: 'Installing',
    cert_unknown: 'Unknown',

    // ── Terminal fallback message ──
    terminal_fallback_msg: 'A terminal window has been opened. Please enter your password in the terminal to complete the certificate installation.',

    // ── Manual steps hint ──
    manual_steps_header: 'If the add-in does not appear automatically, follow these steps to add it manually (first time only):',
    manual_step_1: 'Completely close Word (verify no WINWORD.EXE process in Task Manager)',
    manual_step_2: 'Reopen Word',
    manual_step_3: 'File → Options → Trust Center → Trust Center Settings',
    manual_step_4: 'Click "Trusted Add-in Catalogs" on the left',
    manual_step_5: 'Paste the following path into the "Catalog URL" input and click "Add Catalog":',
    manual_step_6: 'Find the catalog in the list and check "Show in Menu"',
    manual_step_7: 'Click "OK", then completely restart Word again',
    manual_step_8_fn: 'File → Add-ins → More Add-ins → My Add-ins → Shared Folder → Find "{addinName}" and click Add',

    // ── Usage hint ──
    usage_hint_mac: 'After restarting the Office app, click "Add-ins" → "Developer Add-ins" to find the add-in.',
    usage_hint_win_fn: 'After restarting Word, click "Add-ins" → "More Add-ins" → "My Add-ins" → "Shared Folder", find "{addinName}" and add it.',

    // ── Install summary ──
    install_header: '✅ Installation complete!',
    install_cert_line: 'Root certificate: {certStatus}',
    install_share_line: 'Share path: {uncPath}',
    install_no_office: '⚠️ No Office application detected. Please verify that Office is installed and try again.',

    // ── Uninstall ──
    uninstall_failed: 'Uninstall failed: {error}',
    uninstall_unsupported: 'Automatic uninstall is not supported on this platform. Please manually delete the manifest file and registry entry.',
    uninstall_success: '✅ Uninstall complete!',
    uninstall_hint_mac: 'Takes effect after restarting the Office app.',
    uninstall_hint_win: 'After restarting Word, the add-in will no longer appear in the shared folder.',

    // ── WPS add-in ──
    wps_platform_unsupported: 'This platform does not support automatic installation. Please use the manual script on the page to complete the installation.',
    wps_install_failed: 'WPS add-in installation failed: {error}',
    wps_install_success: '✅ WPS add-in installed! Please restart WPS Office. The Sally toolbar will appear shortly.',
    wps_not_found: 'WPS Office installation directory not found. Please verify that WPS Office is installed. You can also use the manual script on the page to complete the installation.',
    wps_uninstall_success: '✅ WPS add-in uninstalled! Please restart WPS Office for the change to take effect.',
    wps_uninstall_failed: 'WPS add-in uninstall failed: {error}',
    wps2019_install_failed: 'WPS 2019+ add-in installation failed: {error}',
    wps2019_install_success: '✅ WPS 2019+ add-in installed! Please restart WPS Office. The Sally toolbar will appear shortly.',
  },
};

/**
 * Resolve language from Accept-Language header or custom x-lang header.
 */
export function getLang(request: { headers: Record<string, string | string[] | undefined> }): Lang {
  // 1. Custom header first
  const xLang = request.headers['x-lang'];
  if (typeof xLang === 'string') {
    const lower = xLang.toLowerCase();
    if (lower.startsWith('en')) return 'en-US';
    if (lower.startsWith('zh')) return 'zh-CN';
  }

  // 2. Accept-Language header
  const acceptLang = request.headers['accept-language'];
  if (typeof acceptLang === 'string') {
    const lower = acceptLang.toLowerCase();
    if (lower.startsWith('en')) return 'en-US';
    if (lower.startsWith('zh')) return 'zh-CN';
  }

  // 3. Default
  return 'zh-CN';
}

/**
 * Lookup a message key and replace {placeholder} params.
 */
export function t(key: string, lang: Lang, params?: Record<string, string>): string {
  let msg = messages[lang]?.[key];
  if (!msg) {
    // Fallback to zh-CN
    msg = messages['zh-CN'][key];
  }
  if (!msg) return key;

  if (params) {
    for (const [k, v] of Object.entries(params)) {
      msg = msg.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
    }
  }

  return msg;
}