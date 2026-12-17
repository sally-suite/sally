"use client"

import { useState, useEffect } from "react"
import { SlidersHorizontal } from "lucide-react"
// import { Button } from "chat-list/components/button"
import Modal from "chat-list/components/modal"
// import { Input } from "chat-list/components/ui/input"
import { Label } from "chat-list/components/ui/label"
import { Slider } from "chat-list/components/ui/slider"
import React from "react"
import { getModelParams, setModelParams, getModel, getProvider } from "chat-list/local/local"
import { useTranslation } from "react-i18next"
import { MAX_TOKENS, TEMPERATURE, getModelMaxTokens } from "chat-list/config/model"
import { ReasoningEffort } from "chat-list/types/openai";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "chat-list/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "chat-list/components/ui/tooltip";
import { HelpCircle } from "lucide-react";
import { useSettingsStore } from 'chat-list/store/chat-core/settings-store';
import { Switch } from "chat-list/components/ui/switch";
import api from '@api/index';

// Admin-managed global config returned by /api/models/get_model_config
interface IAdminModelConfig {
    temperature: number;
    max_tokens: number;
    enable_thinking: boolean;
    reasoning_effort: string;
    locked: boolean;
}

function FieldLabel({ label, description, htmlFor }: { label: string; description: string; htmlFor?: string }) {
    return (
        <div className="flex items-center gap-1">
            <Label htmlFor={htmlFor} className="text-sm">
                {label}
            </Label>
            <TooltipProvider>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <HelpCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                    </TooltipTrigger>
                    <TooltipContent
                        side="top"
                        align="center"
                        collisionPadding={12}
                        className="w-max max-w-[min(18rem,calc(100vw-2rem))] whitespace-normal break-words"
                    >
                        {description}
                    </TooltipContent>
                </Tooltip>
            </TooltipProvider>
        </div>
    );
}

export function LLMConfigModal(props: {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    hideTrigger?: boolean;
} = {}) {
    const [temperature, setTemperature] = useState(TEMPERATURE);
    const [maxTokens, setMaxTokens] = useState(MAX_TOKENS);
    const [reasoningEffort, setReasoningEffort] = useState<ReasoningEffort>('medium');
    const [currentModel, setCurrentModel] = useState('');
    const [locked, setLocked] = useState(false);
    const [innerOpen, setInnerOpen] = useState(false);
    const open = props.open ?? innerOpen;
    const setOpen = (next: boolean) => {
        props.onOpenChange?.(next);
        if (props.open === undefined) {
            setInnerOpen(next);
        }
    };
    const { t } = useTranslation(['base']);
    const enableThinking = useSettingsStore((s) => s.enableThinking);
    const setEnableThinking = useSettingsStore((s) => s.setEnableThinking);

    const modelMaxTokens = getModelMaxTokens(currentModel);

    const onOnfirm = () => {
        if (locked) {
            // Admin-locked config: nothing to save.
            setOpen(false)
            return;
        }
        // Clamp on save to model max
        const clipped = Math.min(maxTokens, modelMaxTokens);
        setModelParams({
            temperature,
            max_tokens: clipped,
            reasoning_effort: reasoningEffort,
            enable_thinking: enableThinking,
        })
        setOpen(false)
    }
    const init = async () => {
        const model = await getModel();
        const provider = await getProvider();
        setCurrentModel(model || '');
        const maxForModel = getModelMaxTokens(model || '');

        // Fetch the admin-managed global config for this model. Silently
        // degrade to local-only behaviour if the request fails.
        let adminConfig: IAdminModelConfig | null = null;
        try {
            adminConfig = await api.getModelConfig({
                provider: provider || '',
                model: model || '',
            });
        } catch (e) {
            console.warn('Failed to load admin model config', e);
        }
        const isAdminLocked = !!(adminConfig && adminConfig.locked);
        setLocked(isAdminLocked);

        if (isAdminLocked && adminConfig) {
            // Locked by admin: force admin values, disable editing, and sync
            // them into local storage so other components stay consistent.
            const params = {
                temperature: adminConfig.temperature,
                max_tokens: Math.min(adminConfig.max_tokens, maxForModel),
                reasoning_effort: (adminConfig.reasoning_effort || 'medium') as ReasoningEffort,
                enable_thinking: adminConfig.enable_thinking,
            };
            setTemperature(params.temperature);
            setMaxTokens(params.max_tokens);
            setReasoningEffort(params.reasoning_effort);
            setEnableThinking?.(params.enable_thinking);
            setModelParams(params);
            return;
        }

        const config = await getModelParams();
        if (config) {
            setTemperature(config.temperature || TEMPERATURE);
            // Clamp on read to current model max
            setMaxTokens(Math.min(config.max_tokens || MAX_TOKENS, maxForModel));
            setReasoningEffort(config.reasoning_effort || 'medium');
        } else if (adminConfig) {
            // No local preference yet: use admin defaults (unlocked).
            setTemperature(adminConfig.temperature || TEMPERATURE);
            setMaxTokens(Math.min(adminConfig.max_tokens || MAX_TOKENS, maxForModel));
            setReasoningEffort((adminConfig.reasoning_effort || 'medium') as ReasoningEffort);
        } else {
            setMaxTokens(maxForModel);
        }
    }
    useEffect(() => {
        if (!open) {
            return;
        }
        init();
    }, [open])
    return (
        <Modal
            title={t('common.model_configuration')}
            trigger={props.hideTrigger ? undefined : <SlidersHorizontal className="h-4 w-4" />}
            open={open}
            onClose={() => setOpen(false)}
            onOpen={() => setOpen(true)}
            onConfirm={onOnfirm}
            confirmText={t('common.confirm')}
            closeText={t('common.close')}
        >
            <div className="flex flex-col space-y-4">
                {locked && (
                    <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300">
                        {t('common.config_locked_by_admin', 'This configuration is locked by the admin.')}
                    </p>
                )}

                <div>
                    <div className="flex items-center justify-between">
                        <FieldLabel label="Temperature" htmlFor="temperature" description={t('common.temperature_description')} />
                        <span className="text-sm font-medium">{temperature}</span>
                    </div>
                    <Slider
                        id="temperature"
                        min={0}
                        max={1}
                        step={0.1}
                        value={[temperature]}
                        onValueChange={(value) => setTemperature(value[0])}
                        disabled={locked}
                        className="my-4"
                    />
                    {/* <p className="text-sm text-muted-foreground">
                        {t('common.temperature_description')}
                    </p> */}
                </div>
                <div>
                    <div className="flex items-center justify-between">
                        <FieldLabel label="Max Tokens" htmlFor="max-tokens" description={`${t('common.maxtokens_description')} (max: ${modelMaxTokens.toLocaleString()})`} />
                        <span className="text-sm font-medium">{maxTokens}</span>
                    </div>
                    {/* <Input
                        id="max-tokens"
                        type="number"
                        value={maxTokens}
                        onChange={(e) => setMaxTokens(Number(e.target.value))}
                        className="mt-2"
                        min={500}
                        step={500}
                        max={4000}
                    /> */}
                    <Slider
                        id="max-tokens"
                        min={300}
                        max={modelMaxTokens}
                        step={100}
                        value={[maxTokens]}
                        onValueChange={(value) => setMaxTokens(Math.min(value[0], modelMaxTokens))}
                        disabled={locked}
                        className="my-4"
                    />
                    {/* <p className="mt-2 text-sm text-muted-foreground">
                        {t('common.maxtokens_description')} (max: {modelMaxTokens.toLocaleString()})
                    </p> */}
                </div>
                <div>
                    <div className="flex items-center justify-between mb-2">
                        <FieldLabel label="Enable Thinking" description={t('common.enable_thinking_description')} />
                        <Switch
                            checked={enableThinking}
                            onCheckedChange={(checked) => setEnableThinking?.(checked)}
                            disabled={locked}
                        />
                    </div>
                    {/* <p className="text-sm text-muted-foreground">
                        {t('common.enable_thinking_description')}
                    </p> */}
                </div>
                <div>
                    <div className="flex items-center justify-between">
                        <FieldLabel label="Reasoning Effort" description={t('common.reasoning_effort_description')} />
                        <span className="text-sm font-medium">{reasoningEffort}</span>
                    </div>
                    <Select
                        value={reasoningEffort}
                        onValueChange={(value: ReasoningEffort) => setReasoningEffort(value)}
                        disabled={locked}
                    >
                        <SelectTrigger id="reasoning-effort" className="w-full mt-2">
                            <SelectValue placeholder="Select reasoning effort" />
                        </SelectTrigger>
                        <SelectContent>
                            {/* <SelectItem value="off">Off</SelectItem> */}
                            <SelectItem value="low">Low</SelectItem>
                            <SelectItem value="medium">Medium</SelectItem>
                            <SelectItem value="high">High</SelectItem>
                            <SelectItem value="xhigh">Xhigh</SelectItem>
                            <SelectItem value="max">Max</SelectItem>
                        </SelectContent>
                    </Select>
                    {/* <p className="mt-2 text-sm text-muted-foreground">
                        Controls the depth of reasoning when thinking is enabled. Only applies when the Thinking toggle is on.
                    </p> */}
                </div>
            </div>
        </Modal>
    )
}

export default LLMConfigModal;
