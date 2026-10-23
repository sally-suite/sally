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
