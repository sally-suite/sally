
import React, { useEffect, useState } from 'react'
import { AlertCircle, Check, CheckCircle2, ChevronRight, Loader2, PlusCircle, XCircle } from 'lucide-react';
import Button from '../button'
import { getHeaderList } from 'chat-list/service/sheet';
import sheetApi from '@api/sheet'
import { chatByPrompt, getModel } from 'chat-list/service/message';
import recoQuestionsPrompt from './temps/recommend-questions.md'
import { buildChatMessage, columnNum2letter, extractJsonDataFromMd, parseCellAddress, template } from 'chat-list/utils';
import {
    HoverCard,
    HoverCardContent,
    HoverCardTrigger,
} from "chat-list/components/ui/hover-card"

import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import useUserState from 'chat-list/hook/useUserState';
import contextTempl from './temps/context-temp.md'
import i18n from 'chat-list/locales/i18n';
import { useTranslation } from 'react-i18next';

const memStore = {
    init: false,
    status: 'uncheck',
    message: '',
    questions: []
}

export default function CheckContext({ className = '' }: { className?: string }) {
    const [status, setStatus] = useState<'uncheck' | 'running' | 'success' | 'failed'>(memStore.status);
    const [sheetInfo, setSheetInfo] = useState<{ currentSheet: string, heads: string[], dataRangeCells: string, headerInDataRange: string }>({});
    const [message, setMessage] = useState(memStore.message);
    const [questions, setQuestions] = useState(memStore.questions);
    const { sendMsg, setDataContext } = useChatState();
    const { user } = useUserState();
    const { t } = useTranslation(['base']);
    const [open, setOpen] = useState(false);

    const recommendInput = async (heads: string[]) => {
        const headStr = heads.join(',')
        const templ = template(recoQuestionsPrompt, {
            lang: i18n.resolvedLanguage
        })
        const result = await chatByPrompt(templ, `Table headers:${headStr}`);
        const data = extractJsonDataFromMd(result.content);
        setQuestions(data.questions)
        setMessage(result.content)
    }
    const checkContext = async () => {
        try {
            setStatus('running')
            setOpen(false);
            const sheet = await sheetApi.getSheetInfo();
            const dataRangeCells = await sheetApi.getRangeA1Notation();
            if (!dataRangeCells || (dataRangeCells && dataRangeCells.indexOf(':') < 0)) {
                setStatus('success');
                setMessage('No data');
                setDataContext('No data')
                return;
            }

            const heads = await getHeaderList();
            if (!heads || heads.length <= 0 || heads.every(p => !p)) {
                setStatus('failed');
                setMessage('No header found');
                setOpen(true)
                return
            }
            setSheetInfo({
                currentSheet: sheet.current,
                heads,
                dataRangeCells: `${sheet.current}!${dataRangeCells}`,
                headerInDataRange: 'Yes'
            })
            await recommendInput(heads);

            const start = dataRangeCells.split(':')[0];
            const { column, row } = parseCellAddress(start);
            const headers = heads.map((h, i) => {
                const letter = columnNum2letter(column + i + 1)
                return `${h}<${letter}${row}>`
            }).join(' , ');

            const content = template(contextTempl, {
                sheets: sheet.sheets.join(' , '),
                currentSheet: sheet.current,
                dataRangeCells: dataRangeCells,
                headers
            })
            setMessage(`${sheet.current}!${dataRangeCells}`);
            setDataContext(content)
            setStatus('success')
            setOpen(true);
        } catch (e) {
            setStatus('failed');
            setMessage('Please retry');
        }
    }
    const onToggle = () => {
        setOpen(!open);
    }
    const onOpenChange = (open: boolean) => {
        setOpen(open);
    }
    const onSendQuest = (quest: string) => {
        sendMsg(buildChatMessage(quest, 'text', 'user', { name: user.username }));
        setOpen(false);
    }
    const onShowPop = () => {
        if (status == 'success') {
            if (questions && questions.length > 0) {
                setOpen(true)
            }
        } else if (status === 'failed') {
            setOpen(true)
        }
    }
    useEffect(() => {
        if (!memStore.init) {
            memStore.init = true;
            checkContext();
        }

    }, [])
    memStore.status = status;
    memStore.message = message;
    memStore.questions = questions;
    return (
        <div className={cn('flex flex-col items-start p-0 relative', className)}>
            {
                open && (
                    <div className=' bg-transparent fixed top-0 right-0 bottom-0 left-0 z-10 pointer-events-auto' onClick={onToggle} ></div>
                )
            }
            <div className=' absolute left-0 bottom-0 z-20'>
                <HoverCard open={open} >
                    <HoverCardTrigger>
                        <div className={cn(
                            'text-gray-500 z-20 cursor-pointer transition-all pointer-events-auto',
                        )}>
                            {
                                status === 'uncheck' && (
                                    <Button className='h-6 px-1 w-auto m-1 bg-white border justify-start' variant='ghost'
                                        onClick={checkContext}
                                    >
                                        {t('context.check_context')}
                                    </Button>
                                )
                            }
                            {
                                status === 'running' && (
                                    <Button loading={true} className='h-6 px-1 w-auto m-1 bg-white border justify-start' variant='ghost'>
                                        {t('context.checking_context')}
                                    </Button>
                                )
                            }
                            {
                                status === 'success' && (
                                    <Button icon={CheckCircle2}
                                        iconClassName='text-primary' className='group h-6 px-1 w-auto m-1 bg-white border justify-start'
                                        variant='ghost'
                                        onClick={checkContext}
                                        onMouseEnter={onShowPop}
                                    >
                                        <span className='w-full text-left group-hover:hidden'>
                                            {message}
                                        </span>
                                        <span className='w-full text-left hidden group-hover:block'>
                                            {t('context.check_context')}
                                        </span>
                                    </Button>

                                )
                            }
                            {
                                status === 'failed' && (
                                    <Button icon={AlertCircle}
                                        className='h-6 px-1 group w-auto m-1 bg-white border  text-red-500 justify-start' variant='ghost'
                                        onClick={checkContext}
                                    >
                                        <span className='w-full group-hover:hidden text-left'>
                                            {message}
                                        </span>
                                        <span className='w-full hidden text-left group-hover:block'>
                                            {t('context.check_context')}
                                        </span>
                                    </Button>
                                )
                            }
                        </div>
                    </HoverCardTrigger>
                    <HoverCardContent side='top' className='ml-1 p-1'>

                        {
                            status === 'success' && questions && questions.length > 0 && (
                                <>
                                    <div className='p-1 text-base font-bold'>
                                        {t('context.suggestions')}
                                    </div>
                                    <p className='p-1 text-sm'>
                                        {t('context.check_is_fine')}
                                    </p>
                                    {
                                        questions.map((item, i) => {
                                            return (
                                                <div key={i}
                                                    className='rounded-sm cursor-pointer border text-sm hover:bg-gray-100 border-gray-100  mt-1 p-1 w-full'
                                                    onClick={onSendQuest.bind(null, item)}
                                                >
                                                    {i + 1}.{' '}{item}
                                                </div>
                                            )
                                        })
                                    }
                                </>
                            )
                        }
                        {
                            status == 'failed' && (
                                <p className='p-1 text-sm whitespace-pre-wrap'>
                                    {t('context.no_header_alert')}
                                </p>
                            )
                        }
                    </HoverCardContent>
                </HoverCard>
            </div>

        </div >
    )
}
