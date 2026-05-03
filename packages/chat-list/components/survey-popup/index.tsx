'use client';

import { useEffect, useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "chat-list/components/ui/dialog";
import SurveyForm from "./SurveyForm";
import { Sparkles } from "lucide-react";
import { useTranslation } from 'react-i18next';
import useUserState from 'chat-list/hook/useUserState';
import React from 'react';
import request from 'chat-list/utils/request'
import useChatState from 'chat-list/hook/useChatState';

interface SurveyConfig {
    id: string;
    surveyType: string;
    version: string;
    language: string;
    questions: {
        questions: Question[];
    };
}

interface Question {
    id: string;
    type: "select" | "multiselect" | "text";
    question: string;
    options?: string[];
    required: boolean;
    condition?: Condition | Condition[];
}

interface Condition {
    field: string;
    includes: string;
}

const popupTranslations = {
    "zh-CN": {
        welcome: "欢迎使用 Sally",
        title: "帮助我们了解您",
        description: "请花几分钟时间完成这份简短的调查，帮助我们为您提供更好的服务。"
    },
    "en-US": {
        welcome: "Welcome to Sally",
        title: "Help Us Understand You",
        description: "Please take a few minutes to complete this short survey to help us serve you better"
    }
};

/**
 * Client component that checks if user needs to complete survey
 * and shows it in a popup if necessary
 */
export default function SurveyPopup() {
    const { i18n } = useTranslation();
    const { user, loading } = useUserState();
    const { platform } = useChatState();
    const [isOpen, setIsOpen] = useState(false);
    const [surveyConfig, setSurveyConfig] = useState<SurveyConfig | null>(null);
    const [isLoadingSurvey, setIsLoadingSurvey] = useState(false);

    const locale = i18n.resolvedLanguage;
    const t = popupTranslations[(locale.startsWith('zh') ? 'zh-CN' : 'en-US')];

    useEffect(() => {
        if (platform == 'google') {
            return;
        }
        if (
            loading ||
            !user?.email ||
            isOpen ||
            isLoadingSurvey
        ) {
            return;
        }

        const storageKey = `survey_completed_${user.email}`;

        const checkSurveyStatus = async () => {
            const cachedStatus = localStorage.getItem(storageKey);
            if (cachedStatus === 'true') {
                return;
            }

            try {
                const data = await request.get('/api/survey/status');
                if (data.needsSurvey) {
                    // 先加载调查数据，准备好后再弹出弹窗
                    setIsLoadingSurvey(true);
                    try {
                        const surveyData = await request.post("/api/survey/get_survey", {
                            type: "onboarding",
                            language: locale.startsWith('zh') ? 'zh-CN' : 'en-US'
                        });
                        if (surveyData) {
                            setSurveyConfig(surveyData);
                            setIsOpen(true);
                        } else {
                            // 数据为空，标记为已完成避免重复弹窗
                            localStorage.setItem(storageKey, 'true');
                        }
                    } catch (surveyError) {
                        console.error('Error loading survey data:', surveyError);
                        // 加载失败，标记为已完成避免重复弹窗
                        localStorage.setItem(storageKey, 'true');
                    } finally {
                        setIsLoadingSurvey(false);
                    }
                } else {
                    localStorage.setItem(storageKey, 'true');
                }
            } catch (error) {
                console.error('Error checking survey status:', error);
            }
        };

        checkSurveyStatus();
    }, [user, loading, isOpen, isLoadingSurvey, locale]);

    const handleComplete = () => {
        setIsOpen(false);
        if (user?.email) {
            localStorage.setItem(`survey_completed_${user.email}`, 'true');
        }
    };

    if (platform == 'google') {
        return null;
    }

    // 数据未准备好时不显示弹窗
    if (!isOpen || !surveyConfig) {
        return null;
    }

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogContent className="max-w-[90vw] max-h-[90vh] overflow-hidden flex flex-col" >
                <DialogHeader className="text-center">
                    <div className="flex justify-center mb-2">
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-sm font-medium text-primary border border-primary/20">
                            <Sparkles className="w-4 h-4 fill-primary/20" />
                            <span>{t.welcome}</span>
                        </div>
                    </div>
                    <DialogTitle className="text-xl font-bold text-center">
                        {t.title}
                    </DialogTitle>
                    <DialogDescription className="text-center text-base mt-2">
                        {t.description}
                    </DialogDescription>
                </DialogHeader>

                <div className="mt-2 flex-1 overflow-hidden flex flex-col">
                    <SurveyForm
                        surveyConfig={surveyConfig}
                        onComplete={handleComplete}
                        hideContainer={true}
                    />
                </div>
            </DialogContent>
        </Dialog>
    );
}
