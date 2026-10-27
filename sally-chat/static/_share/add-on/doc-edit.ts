/**
 * 文档编辑类操作（ONLYOFFICE）
 *
 * 负责选区事件监听、脚本执行、光标移动、去除换行、查找替换（可附带批注）以及弹窗。
 */
import { ReplacementResult } from 'chat-list/types/api/doc';
import { getOnlyOfficeEnterpriseConnector } from 'chat-list/utils/onlyoffice-enterprise-connector';
import { callMethod, runCommand } from './doc-utils';
import { addComment } from './doc-review';

type SelectCallback = (text: string, type?: 'text' | 'image') => void;

/**
 * 是否同时监听 onTargetPositionChanged（键盘选区 / 光标移动）。
 * 默认关闭：该事件在输入时会高频触发，每次都会跨 frame 读取选区；
 * 键盘选区依赖点进聊天面板时的 focusin 兜底。需要时可改为 true。
 */
const ENABLE_TARGET_POSITION_EVENT = false;

/** registSelectEvent 的订阅方。connector 同名事件只能挂一个监听，因此多个订阅方共享一条底层监听。 */
const subscribers = new Set<SelectCallback>();
let attached: { target: any; onMouseUp: () => void; onPos: () => void } | null = null;
let debounceTimer: any = null;
let seq = 0;

/**
 * 读取当前选区：文本优先；文本为空时尝试图片（GetImageDataFromSelection）。
 * 图片选区以 '![IMG](placeholder)' 占位符回调，与 use-selected-image 的约定保持一致。
 */
const readSelection = async (): Promise<{ text: string; type: 'text' | 'image' }> => {
  const text = (await callMethod<string>('GetSelectedText', []))?.trim() || '';
  if (text) {
    return { text, type: 'text' };
  }
  try {
    const img = await callMethod<any>('GetImageDataFromSelection', []);
    if (img && img.src) {
      return { text: '![IMG](placeholder)', type: 'image' };
    }
  } catch {
    // 无图片选区
  }
  return { text: '', type: 'text' };
};

/** 事件源对应的去抖延迟（ms）。 */
const DEBOUNCE_ON_MOUSE_UP_MS = 80;
const DEBOUNCE_TARGET_POSITION_MS = 250;
/** 节流：两次实际读取选区的最小间隔（ms）。onTargetPositionChanged 开启后，输入/移动光标的高频事件依靠它兜底。 */
const MIN_EMIT_INTERVAL_MS = 1000;

let lastEmitAt = 0;

/** 读取并广播选区。seq 用于丢弃过期的读取（连续触发时只保留最后一次）。 */
const emit = async () => {
  if (subscribers.size === 0) return;
  const mySeq = ++seq;
  let result: { text: string; type: 'text' | 'image' };
  try {
    result = await readSelection();
  } catch {
    // 忽略读取失败
    return;
  }
  if (mySeq !== seq) return;
  lastEmitAt = Date.now();
  subscribers.forEach((cb) => {
    try {
      cb(result.text, result.type);
    } catch (e) {
      console.warn('[doc-edit] select callback error:', e);
    }
  });
};

/**
 * 尾随去抖 + 节流：
 *   1. debounce —— 连续事件只保留最后一次，delay 后才发起读取；
 *   2. throttle —— 距上次实际读取不足 MIN_EMIT_INTERVAL_MS 时，顺延到间隔结束再读，
 *      避免 onTargetPositionChanged 高频触发时密集跨 frame 读取选区。
 */
const runEmit = () => {
  debounceTimer = null;
  const wait = lastEmitAt + MIN_EMIT_INTERVAL_MS - Date.now();
  if (wait > 0) {
    debounceTimer = setTimeout(runEmit, wait);
    return;
  }
  emit();
};

const schedule = (delay = DEBOUNCE_ON_MOUSE_UP_MS) => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(runEmit, delay);
};

/** 事件目标优先级：Automation API connector（企业 Web 嵌入）> 插件 Asc.plugin。 */
const getEventTarget = (): any => {
  const connector = getOnlyOfficeEnterpriseConnector();
  if (connector?.attachEvent) return connector;
  const plugin = (window as any).Asc?.plugin;
  if (plugin?.attachEvent) return plugin;
  return null;
};

const detachEvents = () => {
  if (!attached) return;
  try {
    attached.target.detachEvent?.('onExternalMouseUp');
    if (ENABLE_TARGET_POSITION_EVENT) {
      attached.target.detachEvent?.('onTargetPositionChanged');
    }
  } catch {
    // 编辑器可能已销毁
  }
  attached = null;
};

/** 向当前 connector / plugin 挂载事件；目标实例变化（编辑器重建）时重新挂载。 */
const attachEvents = (): boolean => {
  const target = getEventTarget();
  if (!target) return false;
  if (attached?.target === target) return true;
  detachEvents();
  const onMouseUp = () => schedule(DEBOUNCE_ON_MOUSE_UP_MS);
  const onPos = () => schedule(DEBOUNCE_TARGET_POSITION_MS);
  try {
    target.attachEvent('onExternalMouseUp', onMouseUp);
    if (ENABLE_TARGET_POSITION_EVENT) {
      target.attachEvent('onTargetPositionChanged', onPos);
    }
  } catch (e) {
    console.warn('[doc-edit] attach selection events failed:', e);
    attached = null;
    return false;
  }
  attached = { target, onMouseUp, onPos };
  return true;
};

/**
 * 兜底：点进聊天面板（focusin）时读取当前选区。
 * 模块级一次性绑定，不会随组件卸载反复叠加；插件场景 / 无 Automation connector 时主要靠它。
 * 同时用于在 connector 就绪前捕获事件（attach 失败时 attachEvents 无副作用，可重复调用）。
 */
// const onFocusIn = () => {
//   attachEvents();
//   schedule(0);
// };
// document.addEventListener('focusin', onFocusIn);
// // 编辑器重建 / 切换文件后 connector 会换实例，就绪事件里重新挂载
// window.addEventListener('onlyoffice-connector-ready', attachEvents);

/**
 * 注册文本选择事件监听。
 *
 * 企业 Web（ONLYOFFICE Automation API，Docs Developer）：connector.attachEvent('onExternalMouseUp')
 * —— 用户在编辑器中拖选完成即回调。
 * 插件 / 无 Developer 许可：退回 focusin 兜底（点进聊天面板时读取当前选区）。
 *
 * 多个组件可同时订阅（use-selected-image / card-translate-doc / card-papers / index.side 等），
 * 返回各自的取消订阅函数；最后一个订阅方退订后解绑 connector 事件。
 */
// export const registSelectEvent = (callback: SelectCallback): (() => void) => {
//   subscribers.add(callback);
//   attachEvents();
//   return () => {
//     subscribers.delete(callback);
//     if (subscribers.size === 0) {
//       detachEvents();
//       clearTimeout(debounceTimer);
//     }
//   };
// };

export const registSelectEvent = (callback: (text: string, type?: string) => void): (() => void) => {
  let debounceTimer: any = null;
  console.log('[only-chat] registSelectEvent: callback registered');
  const fireCallback = async () => {
    try {
      const text = await callMethod<string>('GetSelectedText', []);
      let currentText = text?.trim() || '';
      if (!currentText) {
        const img = await callMethod<any>('GetImageDataFromSelection', []);
        if(img && img.src){
          currentText = '![IMG](placeholder)';
        }
      }
      console.log('[only-chat] registSelectEvent: firing callback with text:', currentText);
      callback(currentText);
    } catch (e) {
      // 忽略读取失败
    }
  };

  // 方式一：ONLYOFFICE 插件外部事件
  let isRegistered = false;
  const onExternalMouseUp = () => {
    fireCallback();
  };
  const onDocumentMouseUp = () => {
    fireCallback();
  };
  const onDocumentSelectionChange = () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      fireCallback();
    }, 200);
  };


  document.addEventListener('focusin', onDocumentMouseUp);

  return () => {

    document.removeEventListener('focusin', onDocumentMouseUp);

    if (debounceTimer) clearTimeout(debounceTimer);
  };
};

/** 清空订阅并解绑所有事件（测试 / 热更新兜底用）。 */
export const disposeSelectEvents = () => {
  subscribers.clear();
  detachEvents();
  clearTimeout(debounceTimer);
};

/**
 * 执行一段 LLM 生成的 ONLYOFFICE 脚本。
 *
 * 生成代码形如 `function main() {...}` / `async function main() {...}`，主要依赖两类 API：
 *   1. `Api.GetDocument()` 等文档构建 API —— 只在 `Asc.plugin.callCommand` 命令上下文里可用；
 *   2. `Asc.plugin.executeMethod(...)` 编辑器方法 —— 只在插件上下文里可用。
 *
 * 因此这里按代码是否使用 `Api` 分流：
 *   - 使用 `Api`：通过 runCommand（Asc.plugin.callCommand）在编辑器上下文执行。
 *     命令函数用 new Function 构造并把用户代码内联进函数体（callCommand 会把函数
 *     toString() 序列化后以严格模式运行，该上下文里 eval 被禁用、Function 被替换为空
 *     对象，无法再动态求值字符串，只能把代码预先拼进函数源码）。
 *   - 不使用 `Api`（executeMethod / async main）：直接在插件上下文 eval 执行，支持 await。
 *
 * 说明：callCommand 不会等待异步函数，因此 async main 无法同步回传结果；命令返回值
 * 只能回传 JS 标准类型（普通对象/数组/基本类型，Api 对象会被丢弃）。
 * 统一返回 `{ logs, result, error }`。
 */
export const runScript = async (code: string): Promise<any> => {
  // 使用 Api.* 的脚本必须在 callCommand 编辑器上下文执行；否则（executeMethod/async）在插件上下文执行
  return /\bApi\s*\./.test(code) ? runScriptInCommand(code) : runScriptInPlugin(code);
};

/**
 * 在编辑器上下文（callCommand）执行使用 `Api` 的脚本。
 *
 * callCommand 通过回调返回命令执行结果，且返回值只能回传 JS 标准类型
 * （对象会被替换为 undefined），因此这里把 { logs, result, error } 序列化
 * 成 JSON 字符串返回，再由插件侧解析。
 */
const runScriptInCommand = async (code: string): Promise<any> => {
  // 把用户代码内联进命令函数体；该函数随后被 callCommand 序列化后在编辑器上下文执行
  const commandBody = [
    'var __logs = [];',
    'var __origLog = console.log;',
    'console.log = function () {',
    '  var args = Array.prototype.slice.call(arguments);',
    '  var line = args.map(function (a) {',
    '    if (a === null) return "null";',
    '    if (typeof a === "object") { try { return JSON.stringify(a); } catch (e) { return String(a); } }',
    '    return String(a);',
    '  }).join(" ");',
    '  __logs.push(line);',
    '  __origLog.apply(console, args);',
    '};',
    'var __result = undefined;',
    'var __error = null;',
    'try {',
    '  ' + code,
    '  if (typeof main === "function") {',
    '    __result = main();',
    '    if (__result && typeof __result.then === "function") {',
    '      __logs.push("[warning] main 为 async 函数，callCommand 不会等待异步，执行结果无法回传。");',
    '      __result = undefined;',
    '    }',
    '  } else {',
    '    __error = "脚本未定义 main 函数";',
    '  }',
    '} catch (e) {',
    '  __error = e && e.message ? e.message : String(e);',
    '}',
    'try {',
    '  return JSON.stringify({ logs: __logs, result: __result, error: __error });',
    '} catch (e2) {',
    '  return JSON.stringify({ logs: __logs, result: undefined, error: __error || "返回值序列化失败" });',
    '}',
  ].join('\n');

  // 在插件上下文用 new Function 把用户代码内联进函数体；
  // callCommand 会对该函数 toString() 序列化后在编辑器上下文执行。
  // eslint-disable-next-line no-new-func
  const commandFunc = new Function(commandBody);
  const raw = await runCommand(commandFunc, false, true);
  if (typeof raw === 'string' && raw) {
    try {
      return JSON.parse(raw);
    } catch (e) {
      return { logs: [], result: undefined, error: `解析脚本返回值失败: ${raw}` };
    }
  }
  return { logs: [], result: undefined, error: null };
};

/**
 * 在插件上下文 eval 执行（executeMethod / async main），支持 await。
 */
const runScriptInPlugin = async (code: string): Promise<any> => {
  const logs: string[] = [];
  const origLog = console.log;
  (console as any).log = (...args: any[]) => {
    logs.push(args.map((a: any) => (typeof a === 'object' && a !== null ? JSON.stringify(a) : String(a))).join(' '));
    origLog.apply(console, args);
  };
  try {
    let result: any;
    if (/async\s+function\s+main/.test(code)) {
      // eslint-disable-next-line no-eval
      const fn = eval(`(${code})`);
      result = await fn();
    } else {
      // eslint-disable-next-line no-eval
      result = eval(`(${code})()`);
    }
    return { logs, result, error: null };
  } catch (e) {
    return { logs, result: undefined, error: e && e.message ? e.message : String(e) };
  } finally {
    (console as any).log = origLog;
  }
};

/**
 * 移动光标到包含指定锚点文本的位置。
 *
 * 使用 SearchNext 查找并选中下一个匹配的文本（相当于把光标定位过去）；
 * 查找失败时移动到文档开头。
 */
export const moveCursor = async (anchorText: string): Promise<void> => {
  if (!anchorText) return;
  try {
    await callMethod('SearchNext', [anchorText]);
  } catch (e) {
    try {
      await callMethod('MoveCursorToStart', []);
    } catch (e2) {
      // 忽略
    }
  }
};

/**
 * 去除文档中的换行符（把段落内的换行替换为空格）。
 */
export const removeLineBreaks = async (): Promise<void> => {
  await runCommand(() => {
    const doc = Api.GetDocument();
    // §N 只统计正文【顶层段落】（GetElementsCount()/GetElement() 直接返回的段落）；表格内段落
    // 不参与，故遇表格直接跳过。避开 GetAllParagraphs 会把页眉/页脚段落排到最前的
    // 问题（与 ooxml-executor 一致）。
    const paragraphs = (function collectDocParagraphs(d: any): any[] {
      const out: any[] = [];
      try {
        const n = d.GetElementsCount();
        for (let ei = 0; ei < n; ei++) {
          const el = d.GetElement(ei);
          if (!el) continue;
          let kind = '';
          try { kind = String((el.GetClassType && el.GetClassType()) || '').toLowerCase(); } catch (e) { kind = ''; }
          if (!kind) {
            if (el.GetRowsCount && el.GetColumnsCount && el.GetCell) kind = 'table';
            else if (el.AddText && el.GetText) kind = 'paragraph';
          }
          if (kind === 'paragraph') out.push(el);
        }
      } catch (e) {
        try { return d.GetAllParagraphs() || []; } catch (e2) { return []; }
      }
      return out;
    })(doc);
    paragraphs.forEach((p: any) => {
      const text = p.GetText();
      if (text && text.includes('\n')) {
        const cleaned = text.replace(/\n+/g, ' ');
        p.RemoveAllElements();
        p.AddText(cleaned);
      }
    });
  });
};

/**
 * 批量查找替换文本，可选地为替换结果添加批注。
 */
export const replaceTextAndComment = async (
  replacements: { oldText: string; newText: string; comment?: string }[]
): Promise<ReplacementResult> => {
  const result: ReplacementResult = {
    success: true,
    successCount: 0,
    failedReplacements: [],
  };

  for (const r of replacements) {
    try {
      await callMethod('SearchAndReplace', [
        {
          searchString: r.oldText,
          replaceString: r.newText,
          matchCase: true,
        },
      ]);
      result.successCount++;

      if (r.comment) {
        try {
          // 定位到新文本并添加批注
          await callMethod("SearchNext", [
            {
              "searchString": r.newText,
              "matchCase": true
            },
            true
          ]);
          await addComment({ text: r.comment });
        } catch (e) {
          console.warn('[only-chat] 替换后添加批注失败:', e);
        }
      }
    } catch (e) {
      result.failedReplacements.push({
        oldText: r.oldText,
        newText: r.newText,
        comment: r.comment,
        reason: (e as Error).message,
      });
    }
  }

  result.success = result.failedReplacements.length === 0;
  if (result.failedReplacements.length > 0) {
    result.message = `${result.failedReplacements.length} 处替换失败`;
  }
  return result;
};

/**
 * 打开一个弹窗/对话框，并接收回跳页面通过 `window.opener.postMessage` 回传的结果。
 *
 * 说明：ONLYOFFICE 插件没有 Office 的 `displayDialogAsync` / `messageParent` 机制；
 * 回跳页（如 office-chat/src/auth/index.tsx）在非 Office 环境下会执行
 * `window.opener.postMessage(JSON.stringify({ key }), '*')`。
 * 因此这里用 `window.open` 打开新窗口，并监听 `message` 事件接收回传数据，
 * 把原始数据（`event.data`）原样交给回调（与 VSTO 插件的实现保持一致）。
 *
 * 注意：`window.open` 需在用户手势（如按钮点击）中调用，避免被浏览器拦截。
 * 如需插件内自定义模态框，可改用 Asc.plugin.openModal。
 */
export const openDialog = async (
  url: string,
  _options?: any,
  callback?: (result: any) => void
): Promise<void> => {
  let opened: Window | null = null;

  const onMessage = (event: MessageEvent) => {
    // 只处理本次打开的窗口回传的消息（window.open 被拦截时 opened 为 null，退化为不校验来源）
    if (opened && event.source !== opened) return;
    window.removeEventListener('message', onMessage);
    callback?.(event.data);
  };

  window.addEventListener('message', onMessage);
  opened = window.open(url, '_blank');
};

/**
 * 显示侧边面板。
 *
 * 说明：ONLYOFFICE 插件的面板/窗口是在插件配置（config.json）与 plugin 框架中定义的，
 * 插件运行时通过 sendToPlugin / 切换显示逻辑控制。此处提供空实现占位，
 * 具体面板切换应通过 ONLYOFFICE 插件自身的 UI 框架实现。
 */
export const showSidePanel = async (_name: string, _type: string): Promise<void> => {
  console.warn('[only-chat] showSidePanel：ONLYOFFICE 插件请通过插件自身的面板机制显示。');
};

