"use client"

import { useState, useEffect } from "react"
import { SlidersHorizontal } from "lucide-react"
// import { Button } from "chat-list/components/button"
import Modal from "chat-list/components/modal"
// import { Input } from "chat-list/components/ui/input"
import { Label } from "chat-list/components/ui/label"
import { Slider } from "chat-list/components/ui/slider"
import React from "react"
import { getModelParams, setModelParams, getModel } from "chat-list/local/local"
import { useTranslation } from "react-i18next"
import { MAX_TOKENS, TEMPERATURE, getModelMaxTokens } from "chat-list/config/model"
import { ReasoningEffort } from "chat-list/types/openai";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "chat-list/components/ui/select";
import { useSettingsStore } from 'chat-list/store/chat-core/settings-store';
import { Switch } from "chat-list/components/ui/switch";

export function LLMConfigModal(props: {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    hideTrigger?: boolean;
} = {}) {
    const [temperature, setTemperature] = useState(TEMPERATURE);
    const [maxTokens, setMaxTokens] = useState(MAX_TOKENS);
    const [reasoningEffort, setReasoningEffort] = useState<ReasoningEffort>('medium');
    const [currentModel, setCurrentModel] = useState('');
    const [innerOpen, setInnerOpen] = useState(false)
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
        setCurrentModel(model || '');
        const maxForModel = getModelMaxTokens(model || '');

        const config = await getModelParams();
        if (config) {
            setTemperature(config.temperature || TEMPERATURE);
            setMaxTokens(Math.min(config.max_tokens || MAX_TOKENS, maxForModel));
            setReasoningEffort(config.reasoning_effort || 'medium');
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

                <div>
                    <div className="flex items-center justify-between">
                        <Label htmlFor="temperature" className="text-sm">
                            Temperature
                        </Label>
                        <span className="text-sm font-medium">{temperature}</span>
                    </div>
                    <Slider
                        id="temperature"
                        min={0}
                        max={1}
                        step={0.1}
                        value={[temperature]}
                        onValueChange={(value) => setTemperature(value[0])}
                        className="my-4"
                    />
                    <p className="text-sm text-muted-foreground">
                        {t('common.temperature_description')}
                    </p>
                </div>
                <div>
                    <div className="flex items-center justify-between">
                        <Label htmlFor="max-tokens" className="text-sm">
                            Max Tokens
                        </Label>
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
                        className="my-4"
                    />
                    <p className="mt-2 text-sm text-muted-foreground">
                        {t('common.maxtokens_description')} (max: {modelMaxTokens.toLocaleString()})
                    </p>
                </div>
                <div>
                    <div className="flex items-center justify-between mb-2">
                        <Label className="text-sm">
                            {/* {t('common.enable_thinking_label')} */}
                            Enable Thinking
                        </Label>
                        <Switch
                            checked={enableThinking}
                            onCheckedChange={(checked) => setEnableThinking?.(checked)}
                        />
                    </div>
                    <p className="text-sm text-muted-foreground">
                        {t('common.enable_thinking_description')}
                    </p>
                </div>
                <div>
                    <div className="flex items-center justify-between">
                        <Label htmlFor="reasoning-effort" className="text-sm">
                            Reasoning Effort
                        </Label>
                        <span className="text-sm font-medium">{reasoningEffort}</span>
                    </div>
                    <Select
                        value={reasoningEffort}
                        onValueChange={(value: ReasoningEffort) => setReasoningEffort(value)}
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
