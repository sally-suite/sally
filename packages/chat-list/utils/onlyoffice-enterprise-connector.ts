/**
 * OnlyOffice Automation API connector (parent page embedding DocsAPI.DocEditor).
 * Registered from OnlyOfficeEditor on onDocumentReady; consumed by enterprise @api/doc add-on.
 */

export type OnlyOfficeAutomationConnector = {
  callCommand: (
    commandFn: () => unknown,
    callback?: (returnValue: unknown) => void,
    isNoCalc?: boolean
  ) => void;
  executeMethod?: (
    name: string,
    args: unknown[] | null,
    callback: (value: unknown) => void
  ) => void;
  /** Automation API 连接器事件（与插件 SDK 事件列表一致），例如 'onExternalMouseUp'。 */
  attachEvent?: (name: string, callback: (...args: unknown[]) => void) => void;
  detachEvent?: (name: string) => void;
  disconnect?: () => void;
};

let activeConnector: OnlyOfficeAutomationConnector | null = null;

export function setOnlyOfficeEnterpriseConnector(
  connector: OnlyOfficeAutomationConnector | null
): void {
  activeConnector = connector;
}

export function getOnlyOfficeEnterpriseConnector(): OnlyOfficeAutomationConnector | null {
  return activeConnector;
}

export function isOnlyOfficeEnterpriseConnectorReady(): boolean {
  return activeConnector != null;
}

function pluginCallCommandReady(): boolean {
  const Asc: any = (window as any).Asc;
  return typeof Asc?.plugin?.callCommand === 'function';
}

/** Wait for Automation connector or plugin API before doc-agent tools run (enterprise embed). */
export function waitForOnlyOfficeDocumentApi(timeoutMs = 90_000): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (isOnlyOfficeEnterpriseConnectorReady() || pluginCallCommandReady()) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearInterval(poll);
      window.clearTimeout(timer);
      window.removeEventListener('onlyoffice-connector-ready', onReady);
      resolve(ok);
    };
    const onReady = () => finish(true);
    window.addEventListener('onlyoffice-connector-ready', onReady);
    const poll = window.setInterval(() => {
      if (isOnlyOfficeEnterpriseConnectorReady() || pluginCallCommandReady()) {
        finish(true);
      }
    }, 400);
    const timer = window.setTimeout(() => finish(false), timeoutMs);
  });
}
