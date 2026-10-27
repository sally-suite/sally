/**
 * ONLYOFFICE 插件底层工具
 *
 * 统一封装 ONLYOFFICE 插件的两种调用方式：
 *   1. window.Asc.plugin.executeMethod(name, params, callback) —— 调用编辑器方法
 *   2. window.Asc.plugin.callCommand(func, isClose, isCalc, callback) —— 在编辑器上下文
 *      执行 Office JS 语法命令（func 内部使用全局 Api 对象），参数通过 Asc.scope 传入。
 *
 * 所有领域模块（doc-insert / doc-read / doc-edit / doc-style ...）都依赖本文件，
 * 避免重复编写 Promise 包装与单位换算逻辑。
 */

import {
  getOnlyOfficeEnterpriseConnector,
  isOnlyOfficeEnterpriseConnectorReady,
} from 'chat-list/utils/onlyoffice-enterprise-connector';

/**
 * 判断文档 API 是否可用：OnlyOffice 插件侧 Asc.plugin，或企业 Web 嵌入页的 Automation connector。
 */
export function isPluginReady(): boolean {
  const Asc: any = (window as any).Asc;
  if (Asc?.plugin && typeof Asc.plugin.callCommand === 'function') {
    return true;
  }
  if (Asc?.plugin && typeof Asc.plugin.executeMethod === 'function') {
    return true;
  }
  const connector = getOnlyOfficeEnterpriseConnector();
  if (connector?.callCommand || connector?.executeMethod) {
    return true;
  }
  return isOnlyOfficeEnterpriseConnectorReady();
}

function pluginHasCallCommand(): boolean {
  const Asc: any = (window as any).Asc;
  return typeof Asc?.plugin?.callCommand === 'function';
}

/**
 * 调用 ONLYOFFICE 编辑器方法，并把回调式 API 封装成 Promise。
 *
 * executeMethod 会同步返回 boolean 表示该方法是否被支持：
 *   - true  该方法可用，结果通过 callback 异步返回
 *   - false 当前编辑器不支持该方法（或参数错误）
 *
 * @param name  方法名，例如 "GetSelectedText" / "PasteHtml"
 * @param args  传给编辑器方法的参数数组
 * @returns 编辑器方法回调返回值
 */
export function callMethod<T = any>(name: string, args: any[] = []): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (!isPluginReady()) {
      reject(new Error('ONLYOFFICE 文档 API 未就绪（插件或 Automation connector）'));
      return;
    }
    let settled = false;
    const done = (err: Error | null, val?: T) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(val as T);
    };
    try {
      console.log('ONLYOFFICE 方法执行：', name, args);
      const connector = getOnlyOfficeEnterpriseConnector();
      const Asc: any = (window as any).Asc;
      if (typeof Asc?.plugin?.executeMethod !== 'function' && connector?.executeMethod) {
        connector.executeMethod(name, args, (value: unknown) => {
          console.log('ONLYOFFICE 方法执行结果：', value);
          done(null, value as T);
        });
        return;
      }
      if (typeof Asc?.plugin?.executeMethod !== 'function') {
        done(new Error(`ONLYOFFICE 方法 "${name}" 不可用（无 plugin.executeMethod / connector）`));
        return;
      }
      const supported = (window as any).Asc.plugin.executeMethod(name, args, (value: any) => {
        console.log('ONLYOFFICE 方法执行结果：', value);
        done(null, value as T);
      });
      // 同步返回 false 表示该方法不可用；注意 callback 可能仍会触发，用 settled 防重复
      // if (supported === false) {
      //   done(new Error(`ONLYOFFICE 方法 "${name}" 不可用或不支持该参数`));
      // }
    } catch (e) {
      done(e as Error);
    }
  });
}

/**
 * 将数据写入 Asc.scope，供 callCommand 里的命令函数访问。
 * 命令函数运行在与插件隔离的上下文中，只能通过 Asc.scope 取到外部数据。
 */
export function setScope(values: Record<string, any>): void {
  const Asc: any = (window as any).Asc;
  if (Asc) {
    Asc.scope = Object.assign(Asc.scope || {}, values);
    return;
  }
  // Enterprise embedding: scope on window for connector callCommand isolation
  const w = window as any;
  w.Asc = w.Asc || {};
  w.Asc.scope = Object.assign(w.Asc.scope || {}, values);
}

/**
 * 执行编辑器命令（Office JS 语法）。
 *
 * @param func    命令函数，内部可使用全局 Api 对象，并通过 Asc.scope.xxx 读取外部数据。
 *                函数体会被序列化到编辑器沙箱：禁止引用插件侧 import/闭包；辅助逻辑须写在 func 体内。
 * @param isClose 执行后是否关闭插件窗口（默认 false）
 * @param isCalc  执行后是否重新计算文档（默认 true）
 */
export function runCommand(func: () => any, isClose = false, isCalc = true): Promise<any> {
  return new Promise((resolve, reject) => {
    if (!isPluginReady()) {
      reject(new Error('ONLYOFFICE 文档 API 未就绪（插件或 Automation connector）'));
      return;
    }
    try {
      const connector = getOnlyOfficeEnterpriseConnector();
      const Asc: any = (window as any).Asc;
      if (pluginHasCallCommand()) {
        (window as any).Asc.plugin.callCommand(func, isClose, isCalc, (returnValue: any) => resolve(returnValue));
        return;
      }
      if (connector?.callCommand) {
        // Automation API (Docs Developer embedding): isNoCalc is inverse of plugin isCalc
        connector.callCommand(func, (returnValue: unknown) => {
          if (returnValue == null) {
            console.warn('[doc-utils] connector.callCommand 回调返回空值（沙箱内可能抛错或未 return）');
          }
          resolve(returnValue);
        }, !isCalc);
        return;
      }
      reject(
        new Error(
          'ONLYOFFICE callCommand 不可用：请等待文档 onDocumentReady（Automation connector），或使用插件版 Asc.plugin',
        ),
      );
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * 像素 → EMU（ONLYOFFICE 图片尺寸使用 EMU，1 英寸 = 914400 EMU = 25.4mm，即 1mm = 36000 EMU）。
 * 按常见 96 DPI 换算：px -> mm -> EMU。
 */
export function pxToEmu(pixels: number): number {
  if (!pixels || pixels <= 0) return 0;
  return Math.round(pixels * (25.4 / 96) * 36000);
}

/**
 * 毫米 → EMU（1mm = 36000 EMU）
 */
export function mmToEmu(mm: number): number {
  return Math.round(mm * 36000);
}

/**
 * 磅(pt) → OOXML 字号(half-points)。
 * ONLYOFFICE ApiParagraph.SetFontSize / SetTextPr 使用 OOXML 字号（半磅），
 * 而业务层传入的是磅(pt)，例如 12pt 对应 SetFontSize(24)。
 */
export function ptToHalfPoints(pt: number): number {
  return Math.round(pt * 2);
}

/**
 * 十六进制颜色（#RRGGBB）去掉 # 号（ONLYOFFICE 某些颜色参数不接受 #）
 */
export function normalizeColor(color?: string): string {
  if (!color) return '000000';
  return color.replace(/^#/, '');
}

/**
 * 获取当前编辑者用户名（取不到时用默认值）
 */
export function getCurrentUserName(): string {
  const Asc: any = (window as any).Asc;
  return (Asc && Asc.plugin && Asc.plugin.info && Asc.plugin.info.userName) || 'Sally';
}
