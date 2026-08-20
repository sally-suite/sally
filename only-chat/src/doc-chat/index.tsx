import { render } from "chat-list/apps/doc";
import { runCommand, resetExecutionState } from "./commands";

/* ============================================================
 * ONLYOFFICE 插件（单一面板插件，type: "panelRight"）
 * ------------------------------------------------------------
 * 本文件（index.html）既是右侧聊天面板，也负责：
 *   1. 渲染聊天应用（render()）
 *   2. 动态添加自定义工具栏菜单（AddToolbarMenuItem）
 *   3. 响应菜单点击（event_onToolbarMenuClick）
 *
 * 因为菜单和面板都在同一个 iframe 上下文里（都是 index.html），
 * 所以菜单点击可以直接操作面板/应用，不依赖 PluginWindow。
 *
 * 注意：面板型插件（panelRight）在首次打开面板时才运行 init，
 * 因此"Sally"工具栏标签页会在面板打开后出现。
 * ============================================================ */

const TAB_ID = "sally_tab"; // 自定义标签页 id
const TAB_TEXT = "Sally"; // 标签页标题

// 工具栏按钮图标（相对插件目录 resources 下）
const icon = (name: string) => `resources/icons/${name}-80.png`;
// 主按钮（侧边栏入口）用插件自身 logo
const logoIcon = "resources/light/icon.png";

/**
 * 侧边栏（主聊天面板）入口。
 * 本插件就是面板本身（panelRight），点击该项时激活/聚焦面板。
 */
const sidebarItem = {
    id: "sally.sidebar",
    type: "big-button",
    text: "Sally",
    hint: "Open Sally sidebar",
    icons: logoIcon,
    lockInViewMode: false,
};

/* ---- 论文 / 学术写作 ---- */
const paperItems: any[] = [
    { id: "paper.equationNumbering", type: "button", text: "Equation Numbering", hint: "Equation Numbering", icons: icon("equation-numbering") },
    { id: "paper.latex", type: "button", text: "LaTeX to Word", hint: "LaTeX to Word", icons: icon("latex") },
    { id: "paper.markdown", type: "button", text: "Markdown to Word", hint: "Markdown to Word", icons: icon("mark") },
];

/* ---- 数据 / 图像 / 排版 ---- */
const toolItems: any[] = [
    { id: "data.analysis", type: "button", text: "Data Analysis", hint: "Data Analysis", icons: icon("data"), separator: true },
    { id: "image.scanner", type: "button", text: "Image Scanner", hint: "Image Scanner", icons: icon("image") },
    { id: "format.smart", type: "button", text: "Smart Formatting", hint: "Smart Formatting", icons: icon("format") },
];

/* ---- 写作（展开为独立按钮）---- */
const writingItems: any[] = [
    { id: "writing.expand", type: "button", text: "Expand", hint: "Expand", icons: icon("expand") },
    { id: "writing.continue", type: "button", text: "Continue Writing", hint: "Continue Writing", icons: icon("continue") },
    { id: "writing.paraphrase", type: "button", text: "Paraphrase", hint: "Paraphrase", icons: icon("paraphrase") },
    { id: "writing.shorten", type: "button", text: "Shorten", hint: "Shorten", icons: icon("shorten") },
    { id: "writing.summarize", type: "button", text: "Summarize", hint: "Summarize", icons: icon("summarize") },
];

/* ---- 审阅（展开为独立按钮）---- */
const reviewItems: any[] = [
    { id: "review.spellCheck", type: "button", text: "Spelling Check", hint: "Spelling Check", icons: icon("spell"), separator: true },
    { id: "review.grammar", type: "button", text: "Spelling & Grammar", hint: "Spelling & Grammar", icons: icon("grammar") },
    { id: "review.removeComments", type: "button", text: "Remove Comments", hint: "Remove Comments", icons: icon("remove-comments") },
];

/* ---- 文本转换（展开为独立按钮）---- */
const transformItems: any[] = [
    { id: "transform.toTable", type: "button", text: "To Table", hint: "To Table", icons: icon("table"), separator: true },
    { id: "transform.toFlowchart", type: "button", text: "To Flowchart", hint: "To Flowchart", icons: icon("flowchart") },
    { id: "transform.toList", type: "button", text: "To List", hint: "To List", icons: icon("list") },
    { id: "transform.toEquation", type: "button", text: "To Formula", hint: "To Formula", icons: icon("equation") },
];

/* ---- 帮助 ---- */
const helpItem: any = {
    id: "help",
    type: "button",
    text: "Help",
    hint: "Help",
    icons: icon("connect"),
    separator: true,
};

/**
 * 构建主工具栏菜单结构（AddToolbarMenuItem 需要的格式）。
 */
function buildToolbarMenu(): any {
    return {
        guid: (window as any).Asc.plugin.guid,
        tabs: [
            {
                id: TAB_ID,
                text: TAB_TEXT,
                items: [
                    // sidebarItem,
                    // ...paperItems,
                    // ...toolItems,
                    ...writingItems,
                    ...reviewItems,
                    ...transformItems,
                    helpItem,
                ],
            },
        ],
    };
}

/**
 * 激活/聚焦右侧面板（本插件就是面板本身）。
 * 面板型插件的 iframe id 是 "iframe_<guid>"。
 */
function activateSidebar() {
    const plugin: any = (window as any).Asc && (window as any).Asc.plugin;
    if (!plugin) return;
    try {
        plugin.executeMethod("ActivateWindow", ["iframe_" + plugin.guid]);
    } catch (e) {
        // eslint-disable-next-line no-console
        console.error("[Sally] ActivateWindow failed:", e);
    }
}

/**
 * 菜单动作分发。id 对应 buildToolbarMenu 里各按钮/下拉项的 id。
 */
function handleMenuAction(id: string) {
    // eslint-disable-next-line no-console
    console.log("[Sally] toolbar menu click:", id);

    switch (id) {
        case "sally.sidebar":
            activateSidebar();
            break;
        default:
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
        window.Asc.plugin.init = function () {
            // 插件(重新)加载即视为无执行中任务，清掉可能因刷新/中断而残留的执行锁，
            // 否则后续菜单操作会被 debounce 误判为"正在执行"而全部拦截。
            resetExecutionState();
            render();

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
        };
    } else {
        render();
    }
})(window, undefined);
