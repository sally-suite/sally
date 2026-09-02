import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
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
const DEFAULT_MAX_TOKENS = 8000;

// Max output tokens per model (defaults). Used to clamp the Max Tokens slider.
const MODEL_MAX_OUTPUT_TOKENS: Record<string, number> = {
  'gpt-4.1': 32768,
  'gpt-4.1-mini': 32768,
  'gpt-4o': 16384,
  'gpt-4o-mini': 16384,
  'gpt-5': 128000,
  'gpt-5-mini': 128000,
  'deepseek-chat': 8000,
  'deepseek-reasoner': 8000,
  'glm-4.5': 96000,
  'glm-4.5-air': 96000,
  'kimi-k3': 131072,
  'qwen3.7-max': 65536,
  'qwen3.7-plus': 65536,
  'claude-sonnet-4.5': 64000,
  'claude-sonnet-4.6': 64000,
  'claude-haiku-4.5': 64000,
  'gemini-3-pro': 65536,
  default: 8000,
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
}

export default function ModelConfig() {
  const [models, setModels] = useState<ModelRow[]>([]);
  const [configs, setConfigs] = useState<ModelConfigRow[]>([]);
  const [selectedKey, setSelectedKey] = useState('');
  const [form, setForm] = useState<ConfigForm>({
    temperature: DEFAULT_TEMPERATURE,
    max_tokens: DEFAULT_MAX_TOKENS,
    enable_thinking: false,
    reasoning_effort: 'medium',
    locked: false,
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
        toast.error(e.message || '加载模型配置失败');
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
    });
  }, [selectedKey, selectedModel, configMap]);

  const onResetDefaults = () => {
    setForm({
      temperature: DEFAULT_TEMPERATURE,
      max_tokens: modelMaxTokens,
      enable_thinking: false,
      reasoning_effort: 'medium',
      locked: false,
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
      };
      const saved = await saveModelConfig(data);
      setConfigs((prev) => {
        const next = prev.filter((c) => !(c.provider === saved.provider && c.model === saved.model));
        return [...next, saved];
      });
      toast.success('模型配置已保存');
    } catch (e: any) {
      toast.error(e.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>加载中...</span>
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
            <h2 className="px-2 text-lg font-semibold">模型列表</h2>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
            {models.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center text-muted-foreground">
                <Cpu className="mb-2 h-8 w-8" />
                <p className="text-sm">暂无模型，请先在「模型管理」中添加。</p>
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
              <p>请选择一个模型进行配置</p>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-2xl space-y-6 p-6">
              <div>
                <h1 className="text-lg font-semibold">{selectedModel.model}</h1>
                <p className="text-sm text-muted-foreground">
                  {selectedModel.provider} · {selectedModel.baseUrl || '未配置 Base URL'}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2">
                <Button variant="outline" size="sm" onClick={onResetDefaults}>
                  <RotateCcw className="mr-2 h-4 w-4" />
                  恢复默认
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
                  控制输出的随机性，值越高越发散，越低越保守。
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
                  单次生成的最大 Token 数 (max: {modelMaxTokens.toLocaleString()})
                </p>
              </div>

              {/* Enable Thinking */}
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <Label htmlFor="enable-thinking" className="text-sm">
                    Enable Thinking
                  </Label>
                  <p className="text-sm text-muted-foreground">启用深度思考模式（reasoning）。</p>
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
                  思考深度，仅在开启 Enable Thinking 时生效。
                </p>
              </div>

              {/* Locked */}
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <Label htmlFor="locked" className="text-sm">
                    锁定配置
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    开启后，用户端传入的参数将被忽略，强制使用此处配置。
                  </p>
                </div>
                <Switch
                  id="locked"
                  checked={form.locked}
                  onCheckedChange={(checked) => setForm((f) => ({ ...f, locked: checked }))}
                />
              </div>

              <div className="flex justify-end">
                <Button onClick={onSave} disabled={saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  <Save className="mr-2 h-4 w-4" />
                  {saving ? '保存中...' : '保存配置'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

