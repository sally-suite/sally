
import React, { useEffect, useState } from 'react'
import { AlertCircle, Signpost } from 'lucide-react';
import Button from '../button'
import { getHeaderList, getValuesByRange } from 'chat-list/service/sheet';
import sheetApi from '@api/sheet'
import { chatByPrompt } from 'chat-list/service/message';
import recoQuestionsPrompt from './temps/recommend-questions.md'
import { buildChatMessage, extractJsonDataFromMd, template } from 'chat-list/utils';
import {
    HoverCard,
    HoverCardContent,
    HoverCardTrigger,
} from "chat-list/components/ui/hover-card"

import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import useUserState from 'chat-list/hook/useUserState';
import i18n from 'chat-list/locales/i18n';
import { useTranslation } from 'react-i18next';

import './index.less';
import Markdown from '../markdown';

const memStore: any = {
    init: false,
    status: 'uncheck',
    heads: [],
    questions: []
}
let timer: any = null;

export default function CheckContext({ className = '' }: { className?: string }) {
    const [status, setStatus] = useState<'uncheck' | 'running' | 'success' | 'failed' | 'suggest'>(memStore.status);
    const [heads, setHeads] = useState(memStore.heads);
    const [questions, setQuestions] = useState<string[]>(memStore.questions);
    const { sendMsg, docType } = useChatState();
    const { user } = useUserState();
    const { t } = useTranslation(['base']);
    const [open, setOpen] = useState(false);
    const [address, setAddress] = useState('');

    const recommendQuestion = async (heads: string[]): Promise<string[]> => {
        const headStr = heads.join(',')
        const templ = template(recoQuestionsPrompt, {
            lang: i18n.resolvedLanguage
        })
        const result = await chatByPrompt(templ, `Table headers:${headStr}`);
        const data = extractJsonDataFromMd(result.content);
        if (data?.questions && data?.questions.length > 2) {
            data.questions[2] = `@Analyst ${data?.questions[2]}`
        }
        return data?.questions || []
        // return memStore.questions;
    }
    const checkContext = async () => {
        try {
            setStatus('running')
            setQuestions([]);
            const { row, col, colNum, rowNum } = await sheetApi.getRowColNum();
            if (row == 1 && col == 1 && colNum == 1 && rowNum == 1) {
                setStatus('uncheck');
                return;
            }
            let heads;
            if (!address) {
                heads = await getHeaderList();
            } else {
                const values = await getValuesByRange(address);
                heads = values ? values[0] : []
            }
            if (heads.length <= 0 || (heads.filter(p => !p).length / heads.length) >= 0.5) {
                setStatus('failed');
                return
            } else {
                setStatus('success');
            }
            setHeads(heads)
        } catch (e) {
            console.log(e.message)
            setStatus('failed');
        }
    }
    const onToggle = () => {
        setOpen(!open);
    }
    const onClose = () => {
        if (status === 'failed') {
            return;
        }
        setOpen(false);
    }
    const onOpenChange = (open: boolean) => {
        setOpen(open);
    }
    const onSendQuest = (quest: string) => {
        sendMsg(buildChatMessage(quest, 'text', 'user', { name: user.username }));
        setOpen(false);
    }
    const suggest = async () => {
        const quests = await recommendQuestion(heads);
        if (quests && quests.length > 0) {
            setStatus('suggest')
            setQuestions(quests);
            setOpen(true);
        } else {
            setStatus('success');
        }
    }
    const onHidePop = () => {
        if (timer) {
            clearTimeout(timer);
        }
        // setOpen(false);
    }
    const onShowPop = () => {
        if (status === 'running') {
            setOpen(false)
            return;
        }
        timer = setTimeout(() => {
            setOpen(true)
        }, 800)

    }
    const initEvent = () => {
        if (docType === 'sheet') {
            sheetApi.registSelectEvent(async ({ address, values }) => {
                const [sheet, addr] = address.split('!');
                if (addr.indexOf(':') < 0) {
                    // setAddress(address)
                    const sheet = await sheetApi.getSheetInfo();
                    const dataRangeCells = await sheetApi.getRangeA1Notation();
                    setAddress(`${sheet.current}!${dataRangeCells}`)
                } else {
                    setAddress(address)
                }
            })
        }

    }
    const checkHeader = async () => {
        setOpen(false);
        await checkContext();
        setOpen(true);
    }
    const init = async () => {
        if (!memStore.init) {
            memStore.init = true;
            await checkHeader();
            initEvent();
        }
    }
    useEffect(() => {
        init();
    }, [])

    useEffect(() => {
        checkContext();
    }, [address])

    memStore.status = status;
    memStore.heads = heads;
    memStore.questions = questions;
    return (
        <div className={cn('flex flex-col items-start p-0 relative', className)}>
            {
                (status !== 'running' && open) && (
                    <div className=' bg-transparent fixed top-0 right-0 bottom-0 left-0 z-10 pointer-events-auto' onClick={onClose} ></div>
                )
            }
            <div className=' absolute left-0 bottom-0 z-20'>
                <HoverCard open={status !== 'running' && open} >
                    <HoverCardTrigger>
                        <div className={cn(
                            'text-gray-500 z-20 cursor-pointer transition-all pointer-events-auto',
                        )}>
                            {
                                status === 'uncheck' && (
                                    <Button className='context-button' variant='ghost'
                                        icon={Signpost}
                                        onClick={checkHeader}
                                        onMouseEnter={onShowPop}
                                        onMouseLeave={onHidePop}
                                    >
                                        {address || t('sheet.context.check_data')}
                                    </Button>
                                )
                            }
                            {
                                status === 'running' && (
                                    <Button loading={true} className='context-button' variant='ghost'>
                                        {t('sheet.context.checking_data')}
                                    </Button>
                                )
                            }
                            {
                                (status === 'success' || status == 'suggest') && (
                                    <Button icon={Signpost}
                                        className='group context-button'
                                        variant='ghost'
                                        onClick={checkHeader}
                                        onMouseEnter={onShowPop}
                                        onMouseLeave={onHidePop}
                                    >
                                        {
                                            address || t('sheet.context.check_data')
                                        }
                                    </Button>

                                )
                            }
                            {
                                status === 'failed' && (
                                    <Button icon={AlertCircle}
                                        className='context-button text-red-500 ' variant='ghost'
                                        onClick={checkHeader}
                                    >
                                        {
                                            open ? t('sheet.context.check_data') : t('sheet.context.retry')
                                        }
                                    </Button>
                                )
                            }
                        </div>
                    </HoverCardTrigger>
                    <HoverCardContent side='top' className='flex flex-col ml-1 p-1 max-h-96 sm:w-80' onMouseLeave={onClose}>

                        {
                            status === 'success' && (
                                <>
                                    <div className='p-1 text-base font-bold'>
                                        {t('sheet.context.check_data')}
                                    </div>
                                    <Markdown className='flex-1 p-1 text-sm overflow-auto' copyContentBtn={false}>
                                        {t('sheet.context.check_is_fine', 'Table header check completed. Here are the headers I found: {{headers}}.If incorrect, please manually select the table region for rechecking. If everything looks good, would you like me to provide data analysis suggestions?', {
                                            headers: `*${heads.join(',')}*`
                                        })}
                                    </Markdown>
                                    <div className='flex flex-row space-x-1 '>
                                        <Button className=' px-4 mt-2 sm:w-auto' variant='default' onClick={suggest}>
                                            {t('sheet.context.suggestions')}
                                        </Button>
                                        <Button className=' px-4 mt-2 sm:w-auto' variant='secondary' onClick={() => setOpen(false)}>
                                            {t('sheet.context.close')}
                                        </Button>
                                    </div>
                                </>
                            )
                        }
                        {
                            status == 'failed' && (
                                <>
                                    <div className='p-1 text-base font-bold'>
                                        {t('sheet.context.no_header_found')}
                                    </div>
                                    <p className='p-1 text-sm whitespace-pre-wrap'>
                                        {t('sheet.context.no_header_alert')}
                                    </p>
                                    <div className='flex flex-row  space-x-1'>
                                        <Button
                                            className='px-4 sm:w-auto  ' variant='default'
                                            onClick={checkHeader}
                                        >
                                            {
                                                t('sheet.context.retry')
                                            }
                                        </Button>
                                        <Button className=' px-4 sm:w-auto' variant='secondary' onClick={() => setOpen(false)}>
                                            OK, got it
                                        </Button>
                                    </div>
                                </>

                            )
                        }
                        {
                            status === 'uncheck' && (
                                <p className='p-1 text-sm whitespace-pre-wrap'>
                                    {t('sheet.context.check_data_tip')}
                                </p>
                            )
                        }
                        {
                            status === 'suggest' && (
                                <>
                                    <div className='p-1 text-base font-bold'>
                                        {t('sheet.context.suggestions')}
                                    </div>
                                    {
                                        questions.map((item, i) => {
                                            return (
                                                <div key={i}
                                                    className='rounded-sm cursor-pointer border text-sm hover:bg-gray-100 border-gray-200  mt-1 p-1 w-full'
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
                    </HoverCardContent>
                </HoverCard>
            </div>

        </div >
    )
}
