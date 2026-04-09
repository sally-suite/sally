"use client"

import { useState, useEffect } from "react"
import { SlidersHorizontal } from "lucide-react"
// import { Button } from "chat-list/components/button"
import Modal from "chat-list/components/modal"
// import { Input } from "chat-list/components/ui/input"
import { Label } from "chat-list/components/ui/label"
import { Slider } from "chat-list/components/ui/slider"
import React from "react"
import { getModelParams, setModelParams } from "chat-list/local/local"
import { useTranslation } from "react-i18next"
import { MAX_TOKENS, TEMPERATURE } from "chat-list/config/model"
// import { Switch } from "chat-list/components/ui/switch"

export function LLMConfigModal() {
    const [temperature, setTemperature] = useState(TEMPERATURE);
    const [maxTokens, setMaxTokens] = useState(MAX_TOKENS);
    // const [enableThinking, setEnableThinking] = useState(false);
    const [open, setOpen] = useState(false)
    const { t } = useTranslation(['base']);
    const onOnfirm = () => {
        setModelParams({
            temperature,
            max_tokens: maxTokens,
            // enable_thinking: enableThinking,
        })
        setOpen(false)
    }
    const init = async () => {
        const config = await getModelParams();
        if (config) {
            setTemperature(config.temperature || TEMPERATURE);
            setMaxTokens(config.max_tokens || MAX_TOKENS);
            // setEnableThinking(!!config.enable_thinking);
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
            trigger={<SlidersHorizontal className="h-4 w-4" />}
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
                        max={8000}
                        step={100}
                        value={[maxTokens]}
                        onValueChange={(value) => setMaxTokens(value[0])}
                        className="my-4"
                    />
                    <p className="mt-2 text-sm text-muted-foreground">
                        {t('common.maxtokens_description')}
                    </p>
                </div>
                {/* <div>
                    <div className="flex items-center justify-between">
                        <Label htmlFor="enable-thinking" className="text-sm">
                            {t('common.enable_thinking_label')}
                        </Label>
                        <Switch
                            id="enable-thinking"
                            checked={enableThinking}
                            onCheckedChange={setEnableThinking}
                        />
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">
                        {t('common.enable_thinking_description')}
                    </p>
                </div> */}
            </div>
        </Modal>
    )
}

export default LLMConfigModal;
