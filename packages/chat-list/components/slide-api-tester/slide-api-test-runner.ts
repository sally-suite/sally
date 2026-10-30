/**
 * 在前端（OnlyOffice / Enterprise 插件 iframe）中执行：
 *
 *   import slideApi from '@api/slide';
 *   import { runSlideApiSmoke, runSlideApiBatch, invokeSlideApiMethod } from 'chat-list/components/slide-api-tester/slide-api-test-runner';
 *
 *   await runSlideApiSmoke(slideApi);
 *   await invokeSlideApiMethod(slideApi, 'get_slide_detail', { slideId: 'YOUR_ID' });
 */
import type { ISlideService } from 'chat-list/types/api/slide';
import slideApi from '@api/slide';
import {
  invokeSlideApiMethod,
  runSlideApiBatch,
  SLIDE_API_SMOKE_CASES,
  SLIDE_API_METHOD_DEFAULTS,
} from './run-slide-api';

export {
  invokeSlideApiMethod,
  runSlideApiBatch,
  SLIDE_API_SMOKE_CASES,
  SLIDE_API_METHOD_DEFAULTS,
};

export async function runSlideApiSmoke(
  api: ISlideService = slideApi,
  log: (msg: string) => void = console.log
) {
  return runSlideApiBatch(api, SLIDE_API_SMOKE_CASES, log);
}

/** 挂到 window 方便在 DevTools 里：await __slideApiTest.smoke() */
export function attachSlideApiTestGlobals(api: ISlideService = slideApi) {
  const g = globalThis as typeof globalThis & {
    __slideApiTest?: {
      api: ISlideService;
      smoke: () => ReturnType<typeof runSlideApiSmoke>;
      run: typeof invokeSlideApiMethod;
      batch: typeof runSlideApiBatch;
      defaults: typeof SLIDE_API_METHOD_DEFAULTS;
    };
  };
  g.__slideApiTest = {
    api,
    smoke: () => runSlideApiSmoke(api),
    run: (method, args) => invokeSlideApiMethod(api, method, args),
    batch: (cases, log) => runSlideApiBatch(api, cases, log),
    defaults: SLIDE_API_METHOD_DEFAULTS,
  };
  return g.__slideApiTest;
}
