import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Loader2, Save, Cpu, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { fetchModels, fetchModelConfigs, saveModelConfig } from '@/api/admin';
import type { ModelRow, ModelConfigRow, ReasoningEffort } from '@/types';

// Defaults mirror packages/chat-list/config/model.
const DEFAULT_TEMPERATURE = 0.7;
const DEFAULT_MAX_TOKENS = 65536;

// Max output tokens per model (defaults). Used to clamp the Max Tokens slider.
const MODEL_MAX_OUTPUT_TOKENS: Record<string, number> = {
// ===== OpenAI（当前旗舰为 GPT-5.6 系列，gpt-5.6 别名指向 gpt-5.6-sol）=====
    'gpt-5.6-sol': 128000,      // = 'gpt-5.6' 别名，旗舰
    'gpt-5.6-terra': 128000,    // 性价比款
    'gpt-5.6-luna': 128000,     // 高吞吐/低成本款
    // 下列 4.x 系列已从 ChatGPT 下线，Azure 也已陆续退役，仅作兼容保留，建议尽快迁移
    'gpt-4.1': 32768,           // 官方 max_output_tokens 实为 32768（不是 64000）
    'gpt-4.1-mini': 32768,
    'gpt-4.1-nano': 32768,
    'gpt-4o': 16384,
    'gpt-4o-mini': 16384,

    // ===== DeepSeek（deepseek-chat / deepseek-reasoner 即将于 2026-07-24 停用，请改用下方 v4 系列）=====
    'deepseek-v4-flash': 384000,
    'deepseek-v4-pro': 384000,
    'deepseek-chat': 384000,       // 兼容别名，指向 v4-flash 非思考模式，停用倒计时中
    'deepseek-reasoner': 384000,   // 兼容别名，指向 v4-flash 思考模式，停用倒计时中

    // ===== 智谱 GLM（旗舰已是 GLM-5.2）=====
    'glm-5.2': 131072,
    'glm-4.5': 96000,           // 官方文档为 96K，非 64K
    'glm-4.5-air': 96000,
    'glm-4': 4096,               // 老模型，仍保留原值

    // ===== Moonshot Kimi（旗舰已是 K3，K2 系列 2026-05-25 起停止维护）=====
    'kimi-k3': 131072,           // 默认 max_completion_tokens，可配置到 1,048,576
    'kimi-k2.7-code': 131072,
    'kimi-k2.6': 131072,
    'kimi-k2.5': 131072,         // K2.5 将于 2026-08-31 随 moonshot-v1 一起下线

    // ===== 阿里云百炼 Qwen（旗舰已是 Qwen3.7，Qwen-Max/Plus 已过时）=====
    'qwen3.7-max': 65536,
    'qwen3.7-plus': 65536,
    'qwen3.6-flash': 65536,
    'qwen3.8-max-preview': 131072, // 仅 Token Plan 订阅可用，尚未开放按量 API

    // ===== Anthropic Claude（旗舰已是 Sonnet 5 / Opus 4.8 / Fable 5）=====
    'claude-fable-5': 128000,
    'claude-mythos-5': 128000,   // 仅 Project Glasswing 可用
    'claude-opus-4-8': 128000,
    'claude-opus-4-7': 128000,
    'claude-sonnet-5': 128000,
    'claude-sonnet-4-6': 64000,
    'claude-haiku-4-5-20251001': 64000,

    // ===== Google Gemini（旗舰已是 3.1 Pro）=====
    'gemini-3.1-pro': 65536,
    'gemini-3-pro': 65536,       // 官方未升级过输出上限，与 3.1 一致
    'gemini-3-pro-image': 65536,

    // ===== xAI Grok（旗舰已是 Grok 4.5，2026-07-08 发布）=====
    'grok-4.5': 128000,          // ⚠️ xAI 文档未单独公布输出上限，此为业内常见配置值，建议以控制台实测为准
    'grok-4.3': 128000,

    // ===== Meta Llama =====
    'llama-4-maverick': 16384,   // 各托管商略有差异（8K~16K），16384 为 OpenRouter/多数第三方口径

    // 默认兜底
    'default': 65536,
};

function getModelMaxTokens(model: string): number {
  if (!model) return MODEL_MAX_OUTPUT_TOKENS.default;
  const id = model.toLowerCase();
  if (MODEL_MAX_OUTPUT_TOKENS[id] !== undefined) return MODEL_MAX_OUTPUT_TOKENS[id];
  const keys = Object.keys(MODEL_MAX_OUTPUT_TOKENS)
    .filter((k) => k !== 'default')
    .sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (id.startsWith(key)) return MODEL_MAX_OUTPUT_TOKENS[key];
  }
  return MODEL_MAX_OUTPUT_TOKENS.default;
}

const REASONING_OPTIONS: { value: ReasoningEffort; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

const keyOf = (provider: string, model: string) => `${provider}/${model}`;

interface ConfigForm {
  temperature: number;
  max_tokens: number;
  enable_thinking: boolean;
  reasoning_effort: ReasoningEffort;
  locked: boolean;
  self_hosted_compat: boolean;
}

export default function ModelConfig() {
  const { t } = useTranslation('modelConfig');
  const [models, setModels] = useState<ModelRow[]>([]);
  const [configs, setConfigs] = useState<ModelConfigRow[]>([]);
  const [selectedKey, setSelectedKey] = useState('');
  const [form, setForm] = useState<ConfigForm>({
    temperature: DEFAULT_TEMPERATURE,
    max_tokens: DEFAULT_MAX_TOKENS,
    enable_thinking: false,
    reasoning_effort: 'medium',
    locked: false,
    self_hosted_compat: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const configMap = useMemo(() => {
    return configs.reduce<Record<string, ModelConfigRow>>((acc, c) => {
      acc[keyOf(c.provider, c.model)] = c;
      return acc;
    }, {});
  }, [configs]);

  const selectedModel = useMemo(
    () => models.find((m) => keyOf(m.provider, m.model) === selectedKey) || null,
    [models, selectedKey]
  );

  const modelMaxTokens = useMemo(
    () => (selectedModel ? getModelMaxTokens(selectedModel.model) : DEFAULT_MAX_TOKENS),
    [selectedModel]
  );

  // Load configured models + their global configs.
  useEffect(() => {
    (async () => {
      try {
        const [modelList, configList] = await Promise.all([fetchModels(), fetchModelConfigs()]);
        setModels(modelList);
        setConfigs(configList);
        setSelectedKey((prev) =>
          prev && modelList.some((m) => keyOf(m.provider, m.model) === prev)
            ? prev
            : modelList.length
            ? keyOf(modelList[0].provider, modelList[0].model)
            : ''
        );
      } catch (e: any) {
        toast.error(e.message || t('loadFailed'));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Populate the form whenever the selected model changes.
  useEffect(() => {
    if (!selectedModel) return;
    const cfg = configMap[keyOf(selectedModel.provider, selectedModel.model)];
    const max = getModelMaxTokens(selectedModel.model);
    setForm({
      temperature: cfg?.temperature ?? DEFAULT_TEMPERATURE,
      max_tokens: Math.min(cfg?.max_tokens ?? max, max),
      enable_thinking: cfg?.enable_thinking ?? false,
      reasoning_effort: cfg?.reasoning_effort ?? 'medium',
      locked: cfg?.locked ?? false,
      self_hosted_compat: cfg?.self_hosted_compat ?? false,
    });
  }, [selectedKey, selectedModel, configMap]);

  const onResetDefaults = () => {
    setForm({
      temperature: DEFAULT_TEMPERATURE,
      max_tokens: modelMaxTokens,
      enable_thinking: false,
      reasoning_effort: 'medium',
      locked: false,
      self_hosted_compat: false,
    });
  };

  const onSave = async () => {
    if (!selectedModel) return;
    setSaving(true);
    try {
      const data = {
        provider: selectedModel.provider,
        model: selectedModel.model,
        temperature: form.temperature,
        max_tokens: Math.min(form.max_tokens, modelMaxTokens),
        enable_thinking: form.enable_thinking,
        reasoning_effort: form.reasoning_effort,
        locked: form.locked,
        self_hosted_compat: form.self_hosted_compat,
      };
      const saved = await saveModelConfig(data);
      setConfigs((prev) => {
        const next = prev.filter((c) => !(c.provider === saved.provider && c.model === saved.model));
        return [...next, saved];
      });
      toast.success(t('saved'));
    } catch (e: any) {
      toast.error(e.message || t('saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>{t('loading')}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col overflow-hidden">
      <div className="flex flex-1 overflow-hidden bg-background">
        {/* Left sidebar - model list */}
        <div className="flex w-72 flex-col border-r bg-muted/30 p-0">
          <div className="flex shrink-0 items-center justify-between px-4 py-2">
            <h2 className="px-2 text-lg font-semibold">{t('modelList')}</h2>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
            {models.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center text-muted-foreground">
                <Cpu className="mb-2 h-8 w-8" />
                <p className="text-sm">{t('noModels')}</p>
              </div>
            ) : (
              models.map((m) => {
                const key = keyOf(m.provider, m.model);
                const active = key === selectedKey;
                return (
                  <div
                    key={key}
                    className={`flex cursor-pointer items-center justify-between rounded-md px-3 py-2 transition-colors ${
                      active ? 'bg-accent text-accent-foreground' : 'hover:bg-accent'
                    }`}
                    onClick={() => setSelectedKey(key)}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{m.model}</p>
                      <p className="truncate text-xs text-muted-foreground">{m.provider}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right panel - config form */}
        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          {!selectedModel ? (
            <div className="m-auto flex flex-col items-center justify-center text-center text-muted-foreground">
              <Cpu className="mb-4 h-12 w-12" />
              <p>{t('selectModel')}</p>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-2xl space-y-6 p-6">
              <div>
                <h1 className="text-lg font-semibold">{selectedModel.model}</h1>
                <p className="text-sm text-muted-foreground">
                  {selectedModel.provider} · {selectedModel.baseUrl || t('noBaseUrl')}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2">
                <Button variant="outline" size="sm" onClick={onResetDefaults}>
                  <RotateCcw className="mr-2 h-4 w-4" />
                  {t('resetDefaults')}
                </Button>
              </div>

              {/* Temperature */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="temperature" className="text-sm">
                    Temperature
                  </Label>
                  <span className="text-sm font-medium">{form.temperature.toFixed(1)}</span>
                </div>
                <Slider
                  id="temperature"
                  min={0}
                  max={1}
                  step={0.1}
                  value={[form.temperature]}
                  onValueChange={(value) => setForm((f) => ({ ...f, temperature: value[0] }))}
                />
                <p className="text-sm text-muted-foreground">
                  {t('tempDesc')}
                </p>
              </div>

              {/* Max Tokens */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="max-tokens" className="text-sm">
                    Max Tokens
                  </Label>
                  <span className="text-sm font-medium">{form.max_tokens.toLocaleString()}</span>
                </div>
                <Slider
                  id="max-tokens"
                  min={300}
                  max={modelMaxTokens}
                  step={100}
                  value={[form.max_tokens]}
                  onValueChange={(value) =>
                    setForm((f) => ({ ...f, max_tokens: Math.min(value[0], modelMaxTokens) }))
                  }
                />
                <p className="text-sm text-muted-foreground">
                  {t('maxTokensDesc', { max: modelMaxTokens.toLocaleString() })}
                </p>
              </div>

              {/* Enable Thinking */}
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <Label htmlFor="enable-thinking" className="text-sm">
                    Enable Thinking
                  </Label>
                  <p className="text-sm text-muted-foreground">{t('enableThinkingDesc')}</p>
                </div>
                <Switch
                  id="enable-thinking"
                  checked={form.enable_thinking}
                  onCheckedChange={(checked) => setForm((f) => ({ ...f, enable_thinking: checked }))}
                />
              </div>

              {/* Reasoning Effort */}
              <div className="space-y-2">
                <Label htmlFor="reasoning-effort" className="text-sm">
                  Reasoning Effort
                </Label>
                <Select
                  value={form.reasoning_effort}
                  onValueChange={(value: ReasoningEffort) =>
                    setForm((f) => ({ ...f, reasoning_effort: value }))
                  }
                >
                  <SelectTrigger id="reasoning-effort" className="w-full">
                    <SelectValue placeholder="Select reasoning effort" />
                  </SelectTrigger>
                  <SelectContent>
                    {REASONING_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-sm text-muted-foreground">
                  {t('reasoningDesc')}
                </p>
              </div>

              {/* Locked */}
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <Label htmlFor="locked" className="text-sm">
                    {t('locked')}
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    {t('lockedDesc')}
                  </p>
                </div>
                <Switch
                  id="locked"
                  checked={form.locked}
                  onCheckedChange={(checked) => setForm((f) => ({ ...f, locked: checked }))}
                />
              </div>

              {/* Self-hosted compat */}
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <Label htmlFor="self-hosted-compat" className="text-sm">
                    {t('selfHostedCompat')}
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    {t('selfHostedCompatDesc')}
                  </p>
                </div>
                <Switch
                  id="self-hosted-compat"
                  checked={form.self_hosted_compat}
                  onCheckedChange={(checked) => setForm((f) => ({ ...f, self_hosted_compat: checked }))}
                />
              </div>

              <div className="flex justify-end">
                <Button onClick={onSave} disabled={saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  <Save className="mr-2 h-4 w-4" />
                  {saving ? t('saving') : t('save')}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

