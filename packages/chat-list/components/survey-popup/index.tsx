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
    // const { data: session, status } = useSession();
    const { user, loading } = useUserState();
    const [isOpen, setIsOpen] = useState(false);
    // 如果是zh开头的，就用zh-CN，否则用en
    const locale = i18n.resolvedLanguage;
    const t = popupTranslations[(locale.startsWith('zh') ? 'zh-CN' : 'en-US')];

    useEffect(() => {
        // Don't check if:
        // - Session is loading
        // - User is not authenticated
        // - Already on survey page (though we might remove this page)
        // - On admin pages
        // - On API routes
        if (
            loading ||
            !user?.email ||
            isOpen // Don't check again if already open
        ) {
            return;
        }

        const storageKey = `survey_completed_${user.email}`;

        // Check survey status
        const checkSurveyStatus = async () => {
            // Check cache first
            const cachedStatus = localStorage.getItem(storageKey);
            console.log(cachedStatus)
            if (cachedStatus === 'true') {
                return;
            }

            try {
                const data = await request.get('/api/survey/status');
                if (data.needsSurvey) {
                    setIsOpen(true);
                } else {
                    // Cache that they don't need it
                    localStorage.setItem(storageKey, 'true');
                }

            } catch (error) {
                console.error('Error checking survey status:', error);
            }
        };

        checkSurveyStatus();
    }, [user, loading, isOpen]);

    const handleComplete = () => {
        setIsOpen(false);
        if (user?.email) {
            localStorage.setItem(`survey_completed_${user.email}`, 'true');
        }
    };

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
                    <SurveyForm onComplete={handleComplete} hideContainer={true} />
                </div>
            </DialogContent>
        </Dialog>
    );
}
