/**
 * 在前端（OnlyOffice / Enterprise 插件 iframe）中执行：
 *
 *   import sheetApi from '@api/sheet';
 *   import { runSheetApiSmoke, invokeSheetApiMethod } from 'chat-list/components/sheet-api-tester/sheet-api-test-runner';
 *
 *   await runSheetApiSmoke(sheetApi);
 *   await invokeSheetApiMethod(sheetApi, 'getValuesByRange', { rowOrA1Notation: 'A1:D10' });
 */
import type { ISheetService } from 'chat-list/types/api/sheet';
import sheetApi from '@api/sheet';
import {
  invokeSheetApiMethod,
  runSheetApiBatch,
  SHEET_API_SMOKE_CASES,
  SHEET_API_METHOD_DEFAULTS,
} from './run-sheet-api';

export {
  invokeSheetApiMethod,
  runSheetApiBatch,
  SHEET_API_SMOKE_CASES,
  SHEET_API_METHOD_DEFAULTS,
};

export async function runSheetApiSmoke(
  api: ISheetService = sheetApi,
  log: (msg: string) => void = console.log
) {
  return runSheetApiBatch(api, SHEET_API_SMOKE_CASES, log);
}

/** 挂到 window 方便在 DevTools 里：await __sheetApiTest.smoke() */
export function attachSheetApiTestGlobals(api: ISheetService = sheetApi) {
  const g = globalThis as typeof globalThis & {
    __sheetApiTest?: {
      api: ISheetService;
      smoke: () => ReturnType<typeof runSheetApiSmoke>;
      run: typeof invokeSheetApiMethod;
      batch: typeof runSheetApiBatch;
      defaults: typeof SHEET_API_METHOD_DEFAULTS;
    };
  };
  g.__sheetApiTest = {
    api,
    smoke: () => runSheetApiSmoke(api),
    run: (method, args) => invokeSheetApiMethod(api, method, args),
    batch: (cases, log) => runSheetApiBatch(api, cases, log),
    defaults: SHEET_API_METHOD_DEFAULTS,
  };
  return g.__sheetApiTest;
}
