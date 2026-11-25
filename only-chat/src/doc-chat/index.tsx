import { runCommand, resetExecutionState } from "./commands";
import { getOnlyOfficeEditorType, isWordEditor, renderForCurrentEditor } from "../_share/plugin/editor-context";
import i18n from "chat-list/locales/i18n";
import { setLocalStore } from "chat-list/local/local";
// 企业版插件桥：父页面（Sally 前端）经 postMessage 中继 callCommand/executeMethod
// 到本隐藏插件上下文执行（企业版 DS 无 Automation API，见 plugin-bridge.ts）。
import "./plugin-bridge";
// 协作模式能力开关（后台 onlyoffice_collaboration，见 collab-flag.ts；
// 注意不能叫 collab.ts —— 会被 webpack 解析到 collab.tsx 面板）。
import { fetchCollaborationFlag, isCollaborationEnabled } from "./collab-flag";
// 文档上下文（父页面经 plugin-bridge 推送，协作面板打开时需要）。
import { getDocContext } from "./plugin-bridge";

/* ============================================================
 * ONLYOFFICE 插件（主变体 type: "system"，index.html 为隐藏的系统上下文）
 * ------------------------------------------------------------
 * 本文件（index.html）负责：
 *   1. 初始化插件并渲染聊天应用（render()）
 *   2. 动态添加自定义工具栏菜单（AddToolbarMenuItem）
 *   3. 响应菜单点击（event_onToolbarMenuClick），用 PluginWindow
 *      打开右侧聊天面板（index.html）/ 智能排版面板（ai-format.html）
 *
 * 说明：config.json 里主变体是 type:"system"（隐藏、常驻），index.html
 * 本身不是常驻可见面板，因此点击菜单项时通过 new Asc.PluginWindow()
 * + .show() 真正打开一个右侧面板（SDK 会自动生成窗口 id 并注册）。
 * ============================================================ */

const TAB_ID = "sally_tab"; // 自定义标签页 id
// 标签页标题：运行时从同级的 config.json 读取（打包时会被替换为站点名称），
// 见 plugin-brand.ts。init 完成加载前用 getPluginBrandName() 的默认值兜底。

// 工具栏按钮图标（相对插件目录 resources 下）
const icon = (name: string) => `resources/icons/${name}-80.png`;
// 主按钮（侧边栏入口）用插件自身 logo
const logoIcon = "resources/light/icon.png";

/**
 * 读取 doc 命名空间下的翻译文案（菜单 text / hint 多语言）。
 * 文案配置见 packages/chat-list/locales/language/<lang>/doc.json。
 */
const t = (key: string) => i18n.t(`doc:${key}`);

const getPluginBrandName = () => {
    return window.Asc.plugin.name || 'Open'
}


function getFullUrl(name: string): string {
    const location = window.location
    const start = location.pathname.lastIndexOf("/") + 1
    const file = location.pathname.slice(start)
    return location.href.replace(file, name)
}

let itemChache: any = null;

function buildMenuItems() {
    if (itemChache) {
        return itemChache;
    }
    const sidebarItem = {
        id: "sally.sidebar",
        type: "big-button",
        text: getPluginBrandName(),
        hint: getPluginBrandName(),
        icons: logoIcon,
        lockInViewMode: false,
    };

    /* ---- 协作模式（后台开关 onlyoffice_collaboration 控制，见 collab.ts）---- */
    const collabItem: any = {
        id: "sally.collab",
        type: "button",
        text: t("collaboration_mode"),
        hint: t("collaboration_mode"),
        icons: icon("connect"),
        separator: true,
    };

    /* ---- 论文 / 学术写作 ---- */
    const paperItems: any[] = [
        { id: "paper.equationNumbering", type: "button", text: t("equation_numbering"), hint: t("equation_numbering"), icons: icon("equation-numbering") },
        { id: "paper.latex", type: "button", text: t("latex_to_word"), hint: t("latex_to_word"), icons: icon("latex") },
        { id: "paper.markdown", type: "button", text: t("markdown_to_word"), hint: t("markdown_to_word"), icons: icon("mark") },
    ];

    /* ---- 数据 / 图像 / 排版 ---- */
    const toolItems: any[] = [
        // { id: "data.analysis", type: "button", text: "Data Analysis", hint: "Data Analysis", icons: icon("data"), separator: true },
        // { id: "image.scanner", type: "button", text: "Image Scanner", hint: "Image Scanner", icons: icon("image") },
        { id: "format.smart", type: "button", text: t("smart_format"), hint: t("smart_format"), icons: icon("format") },
    ];

    /* ---- 写作（展开为独立按钮）---- */
    const writingItems: any[] = [
        { id: "writing.expand", type: "button", text: t("expand"), hint: t("expand"), icons: icon("expand") },
        { id: "writing.continue", type: "button", text: t("continue_writing"), hint: t("continue_writing"), icons: icon("continue") },
        { id: "writing.paraphrase", type: "button", text: t("paraphrase"), hint: t("paraphrase"), icons: icon("paraphrase") },
        { id: "writing.shorten", type: "button", text: t("shorten"), hint: t("shorten"), icons: icon("shorten") },
        { id: "writing.summarize", type: "button", text: t("summarize"), hint: t("summarize"), icons: icon("summarize") },
    ];

    /* ---- 审阅（展开为独立按钮）---- */
    const reviewItems: any[] = [
        { id: "review.spellCheck", type: "button", text: t("spell_check"), hint: t("spell_check"), icons: icon("spell"), separator: true },
        { id: "review.grammar", type: "button", text: t("spelling_grammar"), hint: t("spelling_grammar"), icons: icon("grammar") },
        { id: "review.removeComments", type: "button", text: t("remove_comments"), hint: t("remove_comments"), icons: icon("remove-comments") },
    ];

    /* ---- 文本转换（展开为独立按钮）---- */
    const transformItems: any[] = [
        { id: "transform.toTable", type: "button", text: t("to_table"), hint: t("to_table"), icons: icon("table"), separator: true },
        { id: "transform.toFlowchart", type: "button", text: t("to_flowchart"), hint: t("to_flowchart"), icons: icon("flowchart") },
        { id: "transform.toList", type: "button", text: t("to_list"), hint: t("to_list"), icons: icon("list") },
        { id: "transform.toEquation", type: "button", text: t("to_formula"), hint: t("to_formula"), icons: icon("equation") },
    ];

    /* ---- 帮助 ---- */
    const helpItem: any = {
        id: "help",
        type: "button",
        text: t("help"),
        hint: t("help"),
        icons: icon("connect"),
        separator: true,
    };

    itemChache = {
        sidebarItem,
        collabItem,
        paperItems,
        toolItems,
        writingItems,
        reviewItems,
        transformItems,
        helpItem
    }
    return itemChache;
}

/**
 * 构建主工具栏菜单结构（AddToolbarMenuItem 需要的格式）。
 */
function buildToolbarMenu(): any {
    const { sidebarItem, collabItem, writingItems, reviewItems, transformItems } = buildMenuItems();
    // 协作菜单对 word/sheet/slide 均可用（面板内部按文档类型适配）；
    // writing/review/transform 等 AI 工具仅 word 显示。
    const items = isWordEditor()
        ? [sidebarItem, ...writingItems, ...reviewItems, ...(isCollaborationEnabled() ? [collabItem] : []), ...transformItems]
        : [sidebarItem, ...(isCollaborationEnabled() ? [collabItem] : [])];
    return {
        guid: (window as any).Asc.plugin.guid,
        tabs: [
            {
                id: TAB_ID,
                text: getPluginBrandName(),
                items,
            },
        ],
    };
}

/**
 * 构建右键菜单结构（AddContextMenuItem 需要的格式）。
 * 顶层只有一个 "Sally" 分组，其子菜单为当前操作：写作 / 审阅 / 转换。
 * 子菜单项不设置 icons：OnlyOffice SDK 无法正确渲染子菜单图标（会回退成插件 logo），
 * 因此干脆不放图标。
 */
function buildContextMenu(): any {
    const { sidebarItem, writingItems, reviewItems, transformItems } = buildMenuItems();
    const subItems = isWordEditor()
        ? [...writingItems, ...reviewItems, ...transformItems].map(({ id, text, hint, separator }) => ({
              id,
              text,
              hint,
              separator,
          }))
        : [];
    return {
        guid: (window as any).Asc.plugin.guid,
        items: [
            {
                id: "sally.context",
                type: "button",
                text: getPluginBrandName(),
                hint: getPluginBrandName(),
                icons: logoIcon,
                items: subItems,
            },
        ],
    };
}


// 已创建的插件面板窗口缓存（key: 目标页面文件名，如 index.html / ai-format.html）。
// 桌面端每次 new PluginWindow().show() 都会生成新 frameId 并真正新开一个面板，
// 因此必须缓存实例：面板已存在时改用 activate() 复用（网页版编辑器会自行按插件
// guid 去重，缓存逻辑对其同样兼容）。面板被关闭时通过 event_asc_onPluginWindowClose
// 清除对应缓存，下次点击才能重新创建。
const pluginWindows: { [key: string]: any } = {};

let pluginUser: any = null;

/** 将已打开的插件右侧面板重新置前（幻灯片选中文本框后会切到原生「文本设置」右侧栏）。 */
function activatePluginPanel(frameId: string | undefined) {
    if (!frameId) {
        return;
    }
    try {
        (window as any).Asc.plugin.executeMethod('ActivateWindow', [frameId]);
    } catch (e) {
        // eslint-disable-next-line no-console
        console.error('[Sally] ActivateWindow failed:', e);
    }
}

/**
 * 居中模态提示弹窗（复用 alert.html 子页面，模式同 commands.ts 的 showSelectTextAlert）。
 */
function showCollabPlaceholder(message?: string) {
    const text = message || t("collaboration_coming_soon");
    const Asc: any = (window as any).Asc;
    try {
        if (!Asc || typeof Asc.PluginWindow !== "function") {
            throw new Error("[Sally] window.Asc.PluginWindow 不可用");
        }
        new Asc.PluginWindow().show({
            url: `${getFullUrl("alert.html")}&sallyAlert=${encodeURIComponent(text)}`,
            description: t("notice"),
            type: "window",
            size: [343, 122],
            buttons: [{ text: t("ok"), primary: true }],
            isVisual: true,
            isModal: true,
            isActivated: true,
            EditorsSupport: ["word", "cell", "slide"],
        });
    } catch (e) {
        // eslint-disable-next-line no-console
        console.error("[Sally] show collab placeholder failed:", e);
    }
}

function openSidebar(url: string) {
    const Asc: any = (window as any).Asc;
    if (!Asc || typeof Asc.PluginWindow !== "function") {
        // eslint-disable-next-line no-console
        console.error("[Sally] window.Asc.PluginWindow 不可用");
        return;
    }

    // 复用已打开/已存在的同页面板（桌面端防止重复新开；网页版行为不变）。
    // 注意：不要在这里用 activate() 复用——面板被用户手动关闭后，SDK 不会把
    // asc_onPluginWindowClose 事件转发回插件主页面，缓存会失效，对已销毁的
    // frameId 调 activate() 会毫无反应。这里改用同一个 PluginWindow 实例
    // （即同一个 window id）重新 show()：窗口还在则复用，已关闭则重建。

    // Append the plugin-provided user info (used by the panel's SSO
    // auto-login as a fallback when localStorage is not shared cross-origin).
    // console.log(baseUrl, url, pluginUser);
    let targetUrl = getFullUrl(url);
    if (pluginUser && pluginUser.id) {
        try {
            const sep = targetUrl.includes('?') ? '&' : '?';
            targetUrl += `${sep}sallySsoUser=${encodeURIComponent(JSON.stringify(pluginUser))}`;
        } catch (e) {
            // eslint-disable-next-line no-console
            console.error("[Sally] serialize plugin user failed:", e);
        }
    }

    // 每次调用都会重新 show()：同一实例重复 show 传给 SDK 的是同一个 window id，
    // 编辑器/桌面端会复用或重建该窗口（show 内部会用当前 variation.url 重新拼接
    // windowID，targetUrl 每次都新建，不会重复追加参数）。
    const variation = {
        url: targetUrl,
        description: getPluginBrandName(),
        type: "panelRight", // "window" | "panel" | "panelRight"
        isVisual: true,
        isModal: false, // panelRight 非模态；true 时与幻灯片原生右侧栏切换冲突
        isActivated: true, // 创建即展开
        EditorsSupport: ["word", "cell", "slide"],
    };

    // 用 SDK 的 PluginWindow.show() 创建子窗口/面板：
    // 它会生成新的窗口 id、把窗口注册到 plugin._windows，
    // 并自动往 url 追加 ?windowID=<id>，子页面才能以插件窗口身份完成初始化。
    try {
        let pluginWindow = pluginWindows[url];
        if (!pluginWindow) {
            pluginWindow = new Asc.PluginWindow();
            pluginWindows[url] = pluginWindow;
        }
        // 首次必须用 PluginWindow.show()，否则 iframe 拿不到正确的 windowID / initialize，
        // 面板会一直停在 index.html 的 Loading。
        const plugin = (window as any).Asc?.plugin;
        const hadOpenPanel = Boolean(pluginWindow.id);
        pluginWindow.show(variation);
        activatePluginPanel(pluginWindow.id);
        // 幻灯片：选中对象后原生右侧栏会顶掉插件面板，show() 可能无效；仅在已成功开过面板时用 ShowWindow 强刷。
        if (
            hadOpenPanel &&
            getOnlyOfficeEditorType() === 'slide' &&
            pluginWindow.id &&
            plugin?.executeMethod
        ) {
            try {
                plugin.executeMethod('ShowWindow', [pluginWindow.id, variation]);
            } catch (e) {
                // eslint-disable-next-line no-console
                console.error('[Sally] ShowWindow (slide reopen) failed:', e);
            }
            activatePluginPanel(pluginWindow.id);
        }
        if (!pluginWindow.id) {
            window.setTimeout(() => activatePluginPanel(pluginWindow.id), 50);
        }
    } catch (e) {
        // eslint-disable-next-line no-console
        console.error("[Sally] ShowWindow failed:", e);
        delete pluginWindows[url];
    }
}

// 面板被关闭时清除缓存（SDK 会向编辑器派发 asc_onPluginWindowClose，若转发到
// 插件主页面则在此清理；主要兜底逻辑是上方“同一实例重新 show”，不依赖本事件）。
if ((window as any).Asc && (window as any).Asc.plugin) {
    (window as any).Asc.plugin.event_asc_onPluginWindowClose = function (frameId: string) {
        for (const key of Object.keys(pluginWindows)) {
            if (pluginWindows[key] && pluginWindows[key].id === frameId) {
                delete pluginWindows[key];
                break;
            }
        }
    };
}

/**
 * 菜单动作分发。id 对应 buildToolbarMenu 里各按钮/下拉项的 id。
 */
function handleMenuAction(id: string) {
    // eslint-disable-next-line no-console
    console.log("[Sally] toolbar menu click:", id);

    switch (id) {
        case "sally.sidebar":
            // 插件主变体是 type:"system"（隐藏），index.html 本身不是常驻可见面板，
            // 所以点击该项要真正打开一个右侧面板（复用 openSidebar 打开 index.html 聊天）。
            openSidebar('index.html');
            break;
        case "format.smart":
            if (isWordEditor()) {
                openSidebar('ai-format.html');
            }
            break;
        case "sally.collab": {
            // 协作模式：打开多人房间聊天面板（collab.html，独立子页面入口）。
            const ctx = getDocContext();
            if (ctx) {
                const qs = new URLSearchParams({
                    projectId: String(ctx.projectId),
                    filePath: ctx.filePath,
                    lang: i18n.language || 'zh-CN',
                    ...(ctx.shareToken ? { shareToken: ctx.shareToken } : {}),
                    ...(ctx.token ? { token: ctx.token } : {}),
                });
                openSidebar(`collab.html?${qs.toString()}`);
            } else {
                // 父页面尚未推送文档上下文（编辑器刚打开就点了协作模式）。
                showCollabPlaceholder(
                    "文档上下文未就绪，请稍候重试\nDocument context is not ready yet, please retry later."
                );
            }
            break;
        }
        default:
            if (!isWordEditor()) {
                break;
            }
            // 执行对应命令（写作/审阅/转换/引用/帮助等）
            void runCommand(id);
            // 同时保留事件转发，供面板应用监听（可选）
            try {
                window.dispatchEvent(new CustomEvent("sally:menu", { detail: { id } }));
            } catch (e) {
                // eslint-disable-next-line no-console
                console.error("[Sally] dispatch sally:menu failed:", e);
            }
            break;
    }
}

/* Render application after Office initializes */
(function (window, undefined) {
    if (window.Asc) {
        window.Asc.plugin.init = async function () {
            console.log("[only-office] plugin.init args:", window.Asc.plugin.name);
            const args = window.Asc.plugin.info.options;

            if (args.user) {
                console.log('[only-office]', args)
                // Keep for the panel URL fallback (see openSidebar) as well.
                pluginUser = args.user;
                setLocalStore('user-info', args.user);
                setLocalStore('doc-id', args.docid);
            }
            // 插件(重新)加载即视为无执行中任务，清掉可能因刷新/中断而残留的执行锁，
            // 否则后续菜单操作会被 debounce 误判为"正在执行"而全部拦截。
            resetExecutionState();
            renderForCurrentEditor();

            // 先拉取协作开关（后台可关闭协作模式；失败默认开启），再注册菜单
            try {
                await fetchCollaborationFlag();
            } catch (e) {
                // eslint-disable-next-line no-console
                console.warn("[Sally] fetchCollaborationFlag failed:", e);
            }

            // 添加自定义工具栏菜单（单独一个 Sally 标签页）
            try {
                (window as any).Asc.plugin.executeMethod("AddToolbarMenuItem", [buildToolbarMenu()]);
            } catch (e) {
                // eslint-disable-next-line no-console
                console.error("[Sally] AddToolbarMenuItem failed:", e);
            }

            // 响应工具栏按钮点击
            (window as any).Asc.plugin.event_onToolbarMenuClick = function (id: string) {
                handleMenuAction(id);
            };

            if (isWordEditor()) {
                // 右键菜单：选中文本后右键时，向编辑器右键菜单注入写作/审阅/转换/帮助等操作
                try {
                    (window as any).Asc.plugin.attachEditorEvent("onContextMenuShow", (options: any) => {
                        (window as any).Asc.plugin.executeMethod("AddContextMenuItem", [buildContextMenu()]);
                    });
                } catch (e) {
                    // eslint-disable-next-line no-console
                    console.error("[Sally] attachEditorEvent(onContextMenuShow) failed:", e);
                }

                const { writingItems, reviewItems, transformItems } = buildMenuItems();
                const contextMenuIds: string[] = [...writingItems, ...reviewItems, ...transformItems].map((i) => i.id);

                contextMenuIds.forEach((id) => {
                    try {
                        (window as any).Asc.plugin.attachContextMenuClickEvent(id, (data: any) => {
                            handleMenuAction(id);
                        });
                    } catch (e) {
                        // eslint-disable-next-line no-console
                        console.error(`[Sally] attachContextMenuClickEvent(${id}) failed:`, e);
                    }
                });
            }
        };
        // 插件按钮点击处理
        window.Asc.plugin.button = (id, windowId) => {
            if (windowId === undefined) {
                window.Asc.plugin.executeCommand("close", "");
            }

            if (windowId) {
                switch (id) {
                    default:
                        window.Asc.plugin.executeMethod("CloseWindow", [windowId]);
                }
            }
        };
    } else {
        renderForCurrentEditor();
    }
})(window, undefined);
