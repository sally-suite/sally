/**
 * 文档编辑类操作（ONLYOFFICE）
 *
 * 负责选区事件监听、脚本执行、光标移动、去除换行、查找替换（可附带批注）以及弹窗。
 */
import { ReplacementResult } from 'chat-list/types/api/doc';
import { callMethod, runCommand } from './doc-utils';
import { addComment } from './doc-review';

/**
 * 注册文本选择事件监听。
 *
 * ONLYOFFICE 插件 SDK 没有直接的文档选区变更事件，
 * 通过监听外部鼠标事件 onExternalMouseUp 在用户点击编辑器时获取当前选中的文本，
 * 同时提供 DOM 事件兜底方案，确保在不同环境下都能生效。
 */
export const registSelectEvent = (callback: (text: string, type?: string) => void): (() => void) => {
  let lastText = '';
  let debounceTimer: any = null;

  const fireCallback = async () => {
    try {
      const text = await callMethod<string>('GetSelectedText', []);
      const currentText = text?.trim() || '';
      if (currentText === lastText) return;
      lastText = currentText;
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

  if ((window as any).Asc?.plugin?.attachEvent) {
    try {
      (window as any).Asc.plugin.attachEvent('onExternalMouseUp', onExternalMouseUp);
      isRegistered = true;
    } catch (e) {
      console.error('Failed to attach onExternalMouseUp event:', e);
    }
  }

  document.addEventListener('mouseup', onDocumentMouseUp);
  document.addEventListener('selectionchange', onDocumentSelectionChange);
  document.addEventListener('keyup', onDocumentSelectionChange);

  return () => {
    if ((window as any).Asc?.plugin?.detachEvent && isRegistered) {
      try {
        (window as any).Asc.plugin.detachEvent('onExternalMouseUp', onExternalMouseUp);
      } catch (e) {
        console.error('Failed to detach onExternalMouseUp event:', e);
      }
      isRegistered = false;
    }
    document.removeEventListener('mouseup', onDocumentMouseUp);
    document.removeEventListener('selectionchange', onDocumentSelectionChange);
    document.removeEventListener('keyup', onDocumentSelectionChange);
    if (debounceTimer) clearTimeout(debounceTimer);
  };
};

/**
 * 执行一段脚本（在插件上下文 eval 执行）。
 */
export const runScript = async (code: string): Promise<void> => {
  // eslint-disable-next-line no-eval
  eval(`(${code})()`);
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
    const paragraphs = doc.GetAllParagraphs();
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
          SearchString: r.oldText,
          ReplaceString: r.newText,
          ReplaceAll: true,
        },
      ]);
      result.successCount++;

      if (r.comment) {
        try {
          // 定位到新文本并添加批注
          await callMethod('SearchNext', [r.newText]);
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
 * 打开一个弹窗/对话框。
 *
 * 说明：ONLYOFFICE 插件使用 window.open 打开外部弹窗；
 * 如需插件内自定义模态框，可改用 Asc.plugin.openModal。
 */
export const openDialog = async (
  url: string,
  _options?: any,
  callback?: (result: any) => void
): Promise<void> => {
  window.open(url, '_blank');
  if (callback) {
    callback(null);
  }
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

