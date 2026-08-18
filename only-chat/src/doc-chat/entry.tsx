
/* ============================================================
 * [已弃用] ONLYOFFICE 插件：自定义工具栏菜单
 * ------------------------------------------------------------
 * 注意：config.json 已改为单一 panelRight 面板插件（index.html），
 * 不再引用本文件（entry.html）。菜单逻辑已迁移到 index.tsx。
 * 本文件仅保留作参考，不再被 OnlyOffice 加载。
 * ============================================================ */

const TAB_ID = "sally_tab"; // 自定义标签页 id
const TAB_TEXT = "Sally"; // 标签页标题

// 工具栏按钮图标统一放在 resources/icons 下（从 office-chat/assets/icons 拷贝）
const icon = (name: string) => `resources/icons/${name}-80.png`;
// 主按钮（侧边栏入口）用插件自身 logo
const logoIcon = "resources/light/icon.png";

/**
 * 侧边栏（主聊天面板）入口。
 * 打开后即聚焦/显示 Sally 侧边栏（插件面板）。
 */
const sidebarItem = {
    id: "sally.sidebar",
    type: "big-button",
    text: "Sally",
    hint: "Open Sally sidebar",
    icons: logoIcon,
    lockInViewMode: false,
};

/* ---- 论文 / 学术写作（对应 office-chat WordPaperGroup）---- */
const paperItems: any[] = [
    // { id: "paper.paperwise", type: "button", text: "PaperWise", hint: "PaperWise", icons: icon("paper"), separator: true },
    // { id: "paper.references", type: "button", text: "References", hint: "References", icons: icon("refer") },
    // { id: "paper.infographic", type: "button", text: "Infographic", hint: "Infographic", icons: icon("flow") },
    // { id: "paper.plots", type: "button", text: "Research Plots", hint: "Research Plots", icons: icon("plot") },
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

/* ---- 写作（下拉）---- */
const writingItem: any = {
    id: "writing",
    type: "button",
    text: "Writing",
    hint: "Writing",
    icons: icon("expand"),
    // separator: true,
    split: false,
    enableToggle: false,
    items: [
        { id: "writing.expand", text: "Expand" },
        { id: "writing.continue", text: "Continue Writing" },
        { id: "writing.paraphrase", text: "Paraphrase" },
        { id: "writing.shorten", text: "Shorten" },
        { id: "writing.summarize", text: "Summarize" },
        { id: "writing.citation", text: "Add Citation" },
    ],
};

/* ---- 审阅（下拉）---- */
const reviewItem: any = {
    id: "review",
    type: "button",
    text: "Review",
    hint: "Review",
    icons: icon("spell"),
    split: false,
    enableToggle: false,
    items: [
        { id: "review.spellCheck", text: "Spelling Check" },
        { id: "review.grammar", text: "Spelling & Grammar" },
        { id: "review.removeComments", text: "Remove Comments" },
    ],
};

/* ---- 文本转换（下拉）---- */
const transformItem: any = {
    id: "transform",
    type: "button",
    text: "Text Transform",
    hint: "Text Transform",
    icons: icon("table"),
    split: false,
    enableToggle: false,
    items: [
        { id: "transform.toTable", text: "To Table" },
        { id: "transform.toFlowchart", text: "To Flowchart" },
        { id: "transform.toList", text: "To List" },
        { id: "transform.toEquation", text: "To Formula" },
    ],
};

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
                    sidebarItem,
                    ...paperItems,
                    ...toolItems,
                    writingItem,
                    reviewItem,
                    transformItem,
                    helpItem,
                ],
            },
        ],
    };
}

/**
 * 当前已打开的右侧侧边栏窗口实例。
 * 用 PluginWindow 实例代替手写的 frameId，便于之后 activate()/close() 开关。
 */
let sidebarWindow: any = null;

/**
 * 计算插件目录下某个文件的绝对地址（相对当前 index.html）。
 */
function getFullUrl(name: string): string {
    const location = window.location;
    const start = location.pathname.lastIndexOf("/") + 1;
    const file = location.pathname.slice(start);
    return location.href.replace(file, name);
}

/**
 * 打开右侧侧边栏，显示插件的 index.html 面板。
 * 首次用 PluginWindow.show() 创建（type: "panelRight" -> 右侧面板），
 * 之后点击菜单仅 activate() 前置聚焦，避免重复创建多个面板。
 */
function openSidebar() {
    const Asc: any = (window as any).Asc;

    // 已创建过面板：直接激活/聚焦并返回
    if (sidebarWindow) {
        try {
            sidebarWindow.activate();
        } catch (e) {
            // eslint-disable-next-line no-console
            console.error("[Sally] ActivateWindow failed:", e);
        }
        return;
    }

    // PluginWindow 是 7.4+ 引入的 API，需要编辑器（web-app）支持窗口/面板
    if (!Asc || typeof Asc.PluginWindow !== "function") {
        // eslint-disable-next-line no-console
        console.error("[Sally] window.Asc.PluginWindow 不可用，请使用 Docs 7.4+ 并确认 web-app 支持插件窗口/面板");
        return;
    }

    const variation = {
        url: getFullUrl("index.html"),
        description: "Sally",
        type: "panelRight", // 右侧面板（侧边栏）
    };

    try {
        sidebarWindow = new Asc.PluginWindow();
        sidebarWindow.show(variation);
    } catch (e) {
        // eslint-disable-next-line no-console
        console.error("[Sally] ShowWindow failed:", e);
    }
}

/**
 * 菜单动作分发。id 对应 buildToolbarMenu 里各按钮/下拉项的 id。
 * 后续在这里补具体功能实现。
 */
function handleMenuAction(id: string) {
    // eslint-disable-next-line no-console
    console.log("[Sally] toolbar menu click:", id);

    switch (id) {
        case "sally.sidebar":
            openSidebar();
            break;

        case "paper.paperwise":
        case "paper.references":
        case "paper.infographic":
        case "paper.plots":
        case "paper.equationNumbering":
        case "paper.latex":
        case "paper.markdown":
            // TODO: 打开对应 agent（如 doc-chat/index.html?agent=paper）
            break;
        case "data.analysis":
            // TODO: 数据分析 agent
            break;
        case "image.scanner":
            // TODO: 图像扫描 agent
            break;
        case "format.smart":
            // TODO: 智能排版
            break;
        case "writing.expand":
        case "writing.continue":
        case "writing.paraphrase":
        case "writing.shorten":
        case "writing.summarize":
        case "writing.citation":
            // TODO: 对选中文本执行写作操作
            break;
        case "review.spellCheck":
        case "review.grammar":
        case "review.removeComments":
            // TODO: 审阅操作
            break;
        case "transform.toTable":
        case "transform.toFlowchart":
        case "transform.toList":
        case "transform.toEquation":
            // TODO: 文本转换
            break;
        case "help":
            // TODO: 帮助
            break;
        default:
            break;
    }
}



/* Render application after Office initializes */
// an Chat plugin of AI
(function (window, undefined) {
    if (window.Asc) {
        window.Asc.plugin.init = function () {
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

    } 


})(window, undefined);
