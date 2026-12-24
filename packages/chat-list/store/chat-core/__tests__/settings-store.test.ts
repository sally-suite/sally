import { beforeEach, describe, expect, it } from 'vitest';
import { hydrateSettingsStore, resetSettingsStore, useSettingsStore } from '../settings-store';
import { DEFAULT_MODEL } from 'chat-list/config/llm';

const local = window.localStorage;

beforeEach(() => {
  local.clear();
  resetSettingsStore();
});

describe('settings-store', () => {
  it('初始 model 为默认模型，provider 为空', () => {
    expect(useSettingsStore.getState().model).toBe(DEFAULT_MODEL);
    expect(useSettingsStore.getState().provider).toBe('');
  });

  it('setModel / setProvider 只更新内存状态', () => {
    useSettingsStore.getState().setModel('gpt-4o-mini' as any);
    useSettingsStore.getState().setProvider('openai');
    expect(useSettingsStore.getState().model).toBe('gpt-4o-mini');
    expect(useSettingsStore.getState().provider).toBe('openai');
  });

  it('enableThinking 初值来自 localStorage，缺省为 false', () => {
    expect(useSettingsStore.getState().enableThinking).toBe(false);
    local.setItem('enable-thinking', 'true');
    resetSettingsStore();
    expect(useSettingsStore.getState().enableThinking).toBe(true);
  });

  it('setEnableThinking 同时写入 localStorage', () => {
    useSettingsStore.getState().setEnableThinking(true);
    expect(local.getItem('enable-thinking')).toBe('true');
    expect(useSettingsStore.getState().enableThinking).toBe(true);
  });

  it('hydrateSettingsStore 重新读取 localStorage 中的 enableThinking', () => {
    useSettingsStore.getState().setEnableThinking(true);
    local.setItem('enable-thinking', 'false');
    hydrateSettingsStore();
    expect(useSettingsStore.getState().enableThinking).toBe(false);
  });
});
