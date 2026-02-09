"use client";

import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { Button } from "chat-list/components/ui/button";
import { Label } from "chat-list/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "chat-list/components/ui/select";
import { Loader2, CheckCircle2 } from "lucide-react";
import { cn } from "chat-list/lib/utils";
import { useTranslation } from "react-i18next";
import request from 'chat-list/utils/request'

interface Condition {
    field: string;
    includes: string;
}

interface Question {
    id: string;
    type: "select" | "multiselect" | "text";
    question: string;
    options?: string[];
    required: boolean;
    condition?: Condition | Condition[];
}

interface SurveyConfig {
    id: string;
    surveyType: string;
    version: string;
    language: string;
    questions: {
        questions: Question[];
    };
}

const translations = {
    "zh-CN": {
        error: "无法加载调查问卷",
        question: "问题",
        select_placeholder: "请选择...",
        prev: "上一步",
        next: "下一步",
        submitting: "提交中...",
        submit: "提交",
    },
    en: {
        error: "Failed to load survey",
        question: "Question",
        select_placeholder: "Please select...",
        prev: "Previous",
        next: "Next",
        submitting: "Submitting...",
        submit: "Submit",
    }
};

interface SurveyFormProps {
    onComplete: () => void;
    className?: string;
    hideContainer?: boolean;
}

export default function SurveyForm({ onComplete, className, hideContainer = false }: SurveyFormProps) {
    const { i18n } = useTranslation();
    const [surveyConfig, setSurveyConfig] = useState<SurveyConfig | null>(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [responses, setResponses] = useState<Record<string, any>>({});
    const [currentStep, setCurrentStep] = useState(0);
    const t = translations[(surveyConfig?.language as 'zh-CN' | 'en') || 'en'];

    const { handleSubmit } = useForm();
    const locale = i18n.resolvedLanguage;
    useEffect(() => {
        fetchSurvey();
    }, [locale]);

    const fetchSurvey = async () => {
        try {
            const data = await request.post("/api/survey/get_survey", {
                type: "onboarding",
                language: locale.startsWith('zh') ? 'zh-CN' : 'en-US'
            });
            setSurveyConfig(data);

        } catch (error) {
            console.error("Error fetching survey:", error);
        } finally {
            setLoading(false);
        }
    };

    const shouldShowQuestion = (question: Question): boolean => {
        if (!question.condition) return true;

        const checkCondition = (condition: Condition) => {
            const { field, includes } = condition;
            const fieldValue = responses[field];

            if (!fieldValue) return false;

            if (Array.isArray(fieldValue)) {
                return fieldValue.includes(includes);
            }

            return fieldValue === includes;
        };

        if (Array.isArray(question.condition)) {
            return question.condition.some(checkCondition);
        }

        return checkCondition(question.condition);
    };

    const visibleQuestions = surveyConfig?.questions.questions.filter(
        shouldShowQuestion
    ) || [];

    const handleResponseChange = (questionId: string, value: any) => {
        setResponses((prev) => ({
            ...prev,
            [questionId]: value,
        }));
    };

    const handleMultiSelectChange = (questionId: string, option: string) => {
        setResponses((prev) => {
            const current = prev[questionId] || [];
            const newValue = current.includes(option)
                ? current.filter((item: string) => item !== option)
                : [...current, option];
            return {
                ...prev,
                [questionId]: newValue,
            };
        });
    };

    const onSubmit = async () => {
        if (!surveyConfig) return;

        setSubmitting(true);
        try {
            await request.post("/api/survey/submit_survey", {
                surveyType: surveyConfig.surveyType,
                questionVersion: surveyConfig.version,
                responses,
            });

            onComplete();
        } catch (error) {
            console.error("Error submitting survey:", error);
        } finally {
            setSubmitting(false);
        }
    };

    const canProceed = () => {
        const currentQuestion = visibleQuestions[currentStep];
        if (!currentQuestion) return false;

        if (currentQuestion.required) {
            const value = responses[currentQuestion.id];
            if (!value) return false;
            if (Array.isArray(value) && value.length === 0) return false;
        }

        return true;
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
        );
    }

    if (!surveyConfig) {
        return (
            <div className="text-center py-12">
                <p className="text-slate-600 dark:text-slate-400">{translations["zh-CN"].error}</p>
            </div>
        );
    }

    const currentQuestion = visibleQuestions[currentStep];
    const isLastQuestion = currentStep === visibleQuestions.length - 1;
    const progress = ((currentStep + 1) / visibleQuestions.length) * 100;

    return (
        <div className={cn("w-full max-w-2xl mx-auto flex-1 overflow-hidden flex flex-col", className)}>
            {/* Progress Bar */}
            <div className="mb-4">
                <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
                        {t.question} {currentStep + 1} / {visibleQuestions.length}
                    </span>
                    <span className="text-sm font-medium text-primary">
                        {Math.round(progress)}%
                    </span>
                </div>
                <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                        className="h-full bg-gradient-to-r from-primary to-blue-500 transition-all duration-500 ease-out"
                        style={{ width: `${progress}%` }}
                    />
                </div>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col flex-colspace-y-4 flex-1 overflow-hidden">
                {/* Question Card */}
                <div
                    key={currentQuestion?.id}
                    className={cn(
                        "flex-1 overflow-scroll p-8 shadow-xl border border-slate-200 dark:border-slate-800 animate-in fade-in slide-in-from-bottom-4 duration-500",
                        !hideContainer ? "bg-white dark:bg-slate-900" : "shadow-none border-none p-0"
                    )}
                >
                    <Label className="text-base font-semibold text-slate-900 dark:text-white mb-4 block">
                        {currentQuestion?.question}
                        {currentQuestion?.required && (
                            <span className="text-red-500 ml-1">*</span>
                        )}
                    </Label>

                    <div className=" pr-2 custom-scrollbar">
                        {currentQuestion?.type === "select" && (
                            <Select
                                value={responses[currentQuestion.id] || ""}
                                onValueChange={(value) =>
                                    handleResponseChange(currentQuestion.id, value)
                                }
                            >
                                <SelectTrigger className="w-full h-12 text-base">
                                    <SelectValue placeholder={t.select_placeholder} />
                                </SelectTrigger>
                                <SelectContent>
                                    {currentQuestion.options?.map((option) => (
                                        <SelectItem key={option} value={option} className="text-base">
                                            {option}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}

                        {currentQuestion?.type === "multiselect" && (
                            <div className="space-y-3">
                                {currentQuestion.options?.map((option) => (
                                    <label
                                        key={option}
                                        className="flex items-center p-4 rounded-lg border-2 border-slate-200 dark:border-slate-700 hover:border-primary dark:hover:border-primary cursor-pointer transition-all duration-200 group"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={
                                                responses[currentQuestion.id]?.includes(option) || false
                                            }
                                            onChange={() =>
                                                handleMultiSelectChange(currentQuestion.id, option)
                                            }
                                            className="w-5 h-5 text-primary border-slate-300 rounded focus:ring-2 focus:ring-primary focus:ring-offset-2"
                                        />
                                        <span className="ml-3 text-base text-slate-700 dark:text-slate-300 group-hover:text-primary dark:group-hover:text-primary transition-colors">
                                            {option}
                                        </span>
                                    </label>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Navigation Buttons */}
                <div className="flex justify-between items-center pt-4">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setCurrentStep((prev) => Math.max(0, prev - 1))}
                        disabled={currentStep === 0 || submitting}
                        className="px-8"
                    >
                        {t.prev}
                    </Button>

                    {!isLastQuestion ? (
                        <Button
                            type="button"
                            onClick={() => setCurrentStep((prev) => prev + 1)}
                            disabled={!canProceed() || submitting}
                            className="px-8 bg-gradient-to-r from-primary to-blue-500 hover:from-primary/90 hover:to-blue-500/90"
                        >
                            {t.next}
                        </Button>
                    ) : (
                        <Button
                            type="submit"
                            disabled={!canProceed() || submitting}
                            className="px-8 bg-gradient-to-r from-primary to-blue-500 hover:from-primary/90 hover:to-blue-500/90"
                        >
                            {submitting ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    {t.submitting}
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 className="w-4 h-4 mr-2" />
                                    {t.submit}
                                </>
                            )}
                        </Button>
                    )}
                </div>
            </form>
        </div>
    );
}
