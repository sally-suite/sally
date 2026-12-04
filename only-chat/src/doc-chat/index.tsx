import { runCommand, resetExecutionState } from "./commands";
import { getOnlyOfficeEditorType, isWordEditor, renderForCurrentEditor } from "../_share/plugin/editor-context";
import i18n from "chat-list/locales/i18n";
import { setLocalStore } from "chat-list/local/local";
// Enterprise plugin bridge: parent (Sally UI) relays callCommand/executeMethod via postMessage
// into this hidden plugin context (enterprise DS has no Automation API; see plugin-bridge.ts).
import "./plugin-bridge";
// Collaboration feature flag (server onlyoffice_collaboration; see collab-flag.ts —
// must not be named collab.ts or webpack resolves to collab.tsx).
import { fetchCollaborationFlag, isCollaborationEnabled } from "./collab-flag";
// Document context (pushed from parent via plugin-bridge; required when opening collab panel).
import { getDocContext } from "./plugin-bridge";

/* ============================================================
 * ONLYOFFICE plugin (main variation type: "system"; index.html is hidden system context)
 * ------------------------------------------------------------
 * This file (index.html) is responsible for:
 *   1. Initializing the plugin and rendering the chat app (render())
 *   2. Adding the custom toolbar menu (AddToolbarMenuItem)
 *   3. Handling toolbar clicks (event_onToolbarMenuClick) and opening the right-side
 *      chat panel (index.html) or smart-format panel (ai-format.html) via PluginWindow
 *
 * Note: config.json uses type:"system" (hidden, always loaded). index.html is not a visible panel,
 * so menu clicks use new Asc.PluginWindow().show() to open the right panel (SDK assigns window id).
 * ============================================================ */

const TAB_ID = "sally_tab"; // custom toolbar tab id
// Tab title: read from sibling config.json at runtime (replaced at build with site name); see plugin-brand.ts.
// Before init, getPluginBrandName() provides the fallback default.

// Toolbar button icons (under plugin resources/)
const icon = (name: string) => `resources/icons/${name}-80.png`;
// Main sidebar entry uses the plugin logo
const logoIcon = "resources/light/icon.png";

/**
 * Resolve doc-namespace i18n strings (menu text / hint).
 * Copy lives in packages/chat-list/locales/language/<lang>/doc.json.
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

    /* ---- Collaboration (onlyoffice_collaboration server flag; see collab-flag.ts) ---- */
    const collabItem: any = {
        id: "sally.collab",
        type: "button",
        text: t("collaboration_mode"),
        hint: t("collaboration_mode"),
        icons: icon("collaborative"),
        separator: true,
    };

    /* ---- Paper / academic writing ---- */
    const paperItems: any[] = [
        { id: "paper.equationNumbering", type: "button", text: t("equation_numbering"), hint: t("equation_numbering"), icons: icon("equation-numbering") },
        { id: "paper.latex", type: "button", text: t("latex_to_word"), hint: t("latex_to_word"), icons: icon("latex") },
        { id: "paper.markdown", type: "button", text: t("markdown_to_word"), hint: t("markdown_to_word"), icons: icon("mark") },
    ];

    /* ---- Data / image / formatting ---- */
    const toolItems: any[] = [
        // { id: "data.analysis", type: "button", text: "Data Analysis", hint: "Data Analysis", icons: icon("data"), separator: true },
        // { id: "image.scanner", type: "button", text: "Image Scanner", hint: "Image Scanner", icons: icon("image") },
        { id: "format.smart", type: "button", text: t("smart_format"), hint: t("smart_format"), icons: icon("format") },
    ];

    /* ---- Writing (flat toolbar buttons) ---- */
    const writingItems: any[] = [
        { id: "writing.expand", type: "button", text: t("expand"), hint: t("expand"), icons: icon("expand") },
        { id: "writing.continue", type: "button", text: t("continue_writing"), hint: t("continue_writing"), icons: icon("continue") },
        { id: "writing.paraphrase", type: "button", text: t("paraphrase"), hint: t("paraphrase"), icons: icon("paraphrase") },
        { id: "writing.shorten", type: "button", text: t("shorten"), hint: t("shorten"), icons: icon("shorten") },
        { id: "writing.summarize", type: "button", text: t("summarize"), hint: t("summarize"), icons: icon("summarize") },
    ];

    /* ---- Review (flat toolbar buttons) ---- */
    const reviewItems: any[] = [
        { id: "review.spellCheck", type: "button", text: t("spell_check"), hint: t("spell_check"), icons: icon("spell"), separator: true },
        { id: "review.grammar", type: "button", text: t("spelling_grammar"), hint: t("spelling_grammar"), icons: icon("grammar") },
        { id: "review.removeComments", type: "button", text: t("remove_comments"), hint: t("remove_comments"), icons: icon("remove-comments") },
    ];

    /* ---- Text transforms (flat toolbar buttons) ---- */
    const transformItems: any[] = [
        { id: "transform.toTable", type: "button", text: t("to_table"), hint: t("to_table"), icons: icon("table"), separator: true },
        { id: "transform.toFlowchart", type: "button", text: t("to_flowchart"), hint: t("to_flowchart"), icons: icon("flowchart") },
        { id: "transform.toList", type: "button", text: t("to_list"), hint: t("to_list"), icons: icon("list") },
        { id: "transform.toEquation", type: "button", text: t("to_formula"), hint: t("to_formula"), icons: icon("equation") },
    ];

    /* ---- Help ---- */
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
 * Build the main toolbar menu payload for AddToolbarMenuItem.
 */
function buildToolbarMenu(): any {
    const { sidebarItem, collabItem, writingItems, reviewItems, transformItems } = buildMenuItems();
    // Collab is available for word/sheet/slide (panel adapts by doc type);
    // writing/review/transform AI tools are word-only.
    const items = isWordEditor()
        ? [sidebarItem, ...(isCollaborationEnabled() ? [collabItem] : []), ...writingItems, ...reviewItems, ...transformItems]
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
 * Build the context menu payload for AddContextMenuItem.
 * Single top-level "Sally" group with writing / review / transform actions.
 * Submenu items omit icons — OnlyOffice cannot render submenu icons and falls back to the plugin logo.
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


// Cache of open plugin panel windows (key: target page file, e.g. index.html / ai-format.html).
// On desktop, each new PluginWindow().show() can allocate a new frameId and open another panel,
// so reuse instances when possible (web editor dedupes by plugin guid; same logic applies).
// event_asc_onPluginWindowClose clears the cache when the panel is closed.
const pluginWindows: { [key: string]: any } = {};

let pluginUser: any = null;

/** Bring the plugin right panel to the front (slides switch to native "text settings" when a text box is selected). */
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
 * Centered modal alert (reuses alert.html; same pattern as showSelectTextAlert in commands.ts).
 */
function showCollabPlaceholder(message?: string) {
    const text = message || t("collaboration_coming_soon");
    const Asc: any = (window as any).Asc;
    try {
        if (!Asc || typeof Asc.PluginWindow !== "function") {
            throw new Error("[Sally] window.Asc.PluginWindow is not available");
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
        console.error("[Sally] window.Asc.PluginWindow is not available");
        return;
    }

    // Reuse an open panel for the same page URL (desktop: avoid duplicate panels; web: unchanged).
    // Do not rely on activate() here — after manual close the SDK may not forward asc_onPluginWindowClose
    // to the plugin main page, so the cache can point at a dead frameId. Re-show the same PluginWindow
    // instance (same window id): reuse if still open, recreate if closed.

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

    // Each call show() again: same instance passes the same window id; editor/desktop reuses or recreates.
    // show() rebuilds windowID from variation.url; targetUrl is fresh each time (no duplicate query params).
    const variation = {
        url: targetUrl,
        description: getPluginBrandName(),
        type: "panelRight", // "window" | "panel" | "panelRight"
        isVisual: true,
        isModal: false, // panelRight is non-modal; true conflicts with slide native right bar
        isActivated: true, // open expanded on create
        EditorsSupport: ["word", "cell", "slide"],
    };

    // PluginWindow.show() creates the child panel: assigns window id, registers in plugin._windows,
    // and appends ?windowID=<id> so the iframe can initialize as a plugin window.
    try {
        let pluginWindow = pluginWindows[url];
        if (!pluginWindow) {
            pluginWindow = new Asc.PluginWindow();
            pluginWindows[url] = pluginWindow;
        }
        // Must use PluginWindow.show() so the iframe gets windowID / initialize; otherwise stuck on Loading.
        const plugin = (window as any).Asc?.plugin;
        const hadOpenPanel = Boolean(pluginWindow.id);
        pluginWindow.show(variation);
        activatePluginPanel(pluginWindow.id);
        // Slides: native right bar can hide the plugin panel; if we had opened once, force refresh via ShowWindow.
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

// Clear cache when a panel closes (if asc_onPluginWindowClose is forwarded here).
// Primary path is re-show on the same instance above; this handler is a fallback.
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
 * Dispatch toolbar/context menu actions (id matches buildToolbarMenu entries).
 */
function handleMenuAction(id: string) {
    // eslint-disable-next-line no-console
    console.log("[Sally] toolbar menu click:", id);

    switch (id) {
        case "sally.sidebar":
            // Main variation is type:"system" (hidden); open the chat panel via openSidebar.
            openSidebar('index.html');
            break;
        case "format.smart":
            if (isWordEditor()) {
                openSidebar('ai-format.html');
            }
            break;
        case "sally.collab": {
            // Collaboration: open collab.html multi-user room panel.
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
                // Parent has not pushed document context yet (collab clicked right after editor open).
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
            void runCommand(id);
            // Optional: forward for panel listeners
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
            // Plugin load/reload: clear stale execution locks so debounce does not block menu actions.
            resetExecutionState();
            renderForCurrentEditor();

            // Fetch collaboration flag (server can disable; default on if fetch fails), then register menu
            try {
                await fetchCollaborationFlag();
            } catch (e) {
                // eslint-disable-next-line no-console
                console.warn("[Sally] fetchCollaborationFlag failed:", e);
            }

            // Add custom toolbar tab (single Sally tab)
            try {
                (window as any).Asc.plugin.executeMethod("AddToolbarMenuItem", [buildToolbarMenu()]);
            } catch (e) {
                // eslint-disable-next-line no-console
                console.error("[Sally] AddToolbarMenuItem failed:", e);
            }

            // Toolbar menu clicks
            (window as any).Asc.plugin.event_onToolbarMenuClick = function (id: string) {
                handleMenuAction(id);
            };

            if (isWordEditor()) {
                // Context menu: inject writing/review/transform actions when text is selected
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
        // Plugin button handler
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
