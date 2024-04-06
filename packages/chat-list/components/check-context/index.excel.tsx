
import React, { useEffect, useState } from 'react'
import { AlertCircle, Signpost } from 'lucide-react';
import Button from '../button'
import { getHeaderList } from 'chat-list/service/sheet';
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
    message: '',
    questions: []
}

export default function CheckContext({ className = '' }: { className?: string }) {
    const [status, setStatus] = useState<'uncheck' | 'running' | 'success' | 'failed'>(memStore.status);
    const [sheetInfo, setSheetInfo] = useState<{ currentSheet: string, heads: string[], dataRangeCells: string, headerInDataRange: string }>({});
    const [message, setMessage] = useState(memStore.message);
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
    // const checkDataRange = async () => {
    //     const sheet = await sheetApi.getSheetInfo();
    //     const dataRangeCells = await sheetApi.getRangeA1Notation();
    //     if (sheet.current === sheetInfo.currentSheet && sheetInfo.dataRangeCells === dataRangeCells) {
    //         return;
    //     }
    //     setSheetInfo({
    //         ...sheetInfo,
    //         currentSheet: sheet.current,
    //         dataRangeCells: dataRangeCells
    //     })
    // }
    const checkContext = async () => {
        try {
            setStatus('running')
            setMessage('');
            setOpen(false);
            setQuestions([])

            const range = await sheetApi.getActiveRange();
            if (range.colNum > 1 && range.rowNum > 1) {
                // setMessage(`You selected data range:**${range.address}**\n Then you can ask questions to this data now.`);
                setMessage(t('sheet.context.ask_selected_range', '', {
                    ns: 'base',
                    address: range.address
                }))
                setStatus('success');
                setOpen(true);
                return;
            }


            const sheet = await sheetApi.getSheetInfo();
            const dataRangeCells = await sheetApi.getRangeA1Notation();
            if (!dataRangeCells || (dataRangeCells && dataRangeCells.indexOf(':') < 0)) {
                setStatus('success');
                setMessage(t('sheet.context.no_data'));
                return;
            }

            const heads = await getHeaderList();
            console.log(heads)
            if (!heads || heads.length <= 0 || heads.every(p => !p)) {
                setStatus('failed');
                setMessage(t('sheet.context.no_header_found'));
                setOpen(true)
                return
            }
            setSheetInfo({
                currentSheet: sheet.current,
                heads,
                dataRangeCells: dataRangeCells,
                headerInDataRange: 'Yes'
            })

            // const start = dataRangeCells.split(':')[0];
            // const { column, row } = parseCellAddress(start);
            // const headers = heads.map((h, i) => {
            //     const letter = columnNum2letter(column + i + 1)
            //     return `${h}<${letter}${row}>`
            // }).join(' , ');

            // const content = template(contextTempl, {
            //     sheets: sheet.sheets.join(' , '),
            //     currentSheet: sheet.current,
            //     dataRangeCells: dataRangeCells,
            //     headers
            // })
            const quests = await recommendQuestion(heads);
            if (quests && quests.length > 0) {
                setStatus('success')
                setQuestions(quests);
                setOpen(true);
            } else {
                setStatus('success');
            }
        } catch (e) {
            setStatus('failed');
            setMessage(t('sheet.context.retry', 'Please retry'));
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
        } else if (status === 'uncheck') {
            setOpen(true)
        }
    }
    const initEvent = () => {
        if (docType === 'sheet') {
            sheetApi.registSelectEvent(async ({ address, values }) => {
                const [sheet, addr] = address.split('!');
                if (addr.indexOf(':') < 0) {
                    // setAddress(address)
                    const sheet = await sheetApi.getSheetInfo();
                    console.log(sheet)
                    const dataRangeCells = await sheetApi.getRangeA1Notation();
                    console.log(dataRangeCells)
                    setMessage('');
                    setAddress(`${sheet.current}!${dataRangeCells}`)
                } else {
                    setAddress(address)
                }

            })
        }

    }
    useEffect(() => {
        // if (!memStore.init) {
        //     memStore.init = true;
        //     checkContext();
        // }
        initEvent();
        return () => {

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
                <HoverCard open={open}  >
                    <HoverCardTrigger>
                        <div className={cn(
                            'text-gray-500 z-20 cursor-pointer transition-all pointer-events-auto',
                        )}>
                            {
                                status === 'uncheck' && (
                                    <Button className='context-button' variant='ghost'
                                        icon={Signpost}
                                        onClick={checkContext}
                                        onMouseEnter={onShowPop}
                                        onMouseLeave={onToggle}
                                    >
                                        {
                                            open ? t('sheet.context.check_data') : (address || t('sheet.context.check_data'))
                                        }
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
                                status === 'success' && (
                                    <Button icon={Signpost}
                                        className='group context-button'
                                        variant='ghost'
                                        onClick={checkContext}
                                        onMouseEnter={onShowPop}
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
                                        onClick={checkContext}
                                        onMouseEnter={onShowPop}
                                        onMouseLeave={onToggle}
                                    >
                                        {
                                            open ? t('sheet.context.check_data') : message
                                        }
                                    </Button>
                                )
                            }
                        </div>
                    </HoverCardTrigger>
                    <HoverCardContent side='top' className='ml-1 p-1 sm:w-80'>
                        {
                            status === 'success' && message && (
                                <Markdown className='p-1 text-sm'>
                                    {message}
                                </Markdown>
                            )
                        }
                        {
                            status === 'success' && questions && questions.length > 0 && (
                                <>
                                    <div className='p-1 text-base font-bold'>
                                        {t('sheet.context.suggestions')}
                                    </div>
                                    <p className='p-1 text-sm'>
                                        {t('sheet.context.check_is_fine')}
                                    </p>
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
                        {
                            status == 'failed' && (
                                <>
                                    <div className='p-1 text-base font-bold'>
                                        {t('sheet.context.no_header_found')}
                                    </div>
                                    <p className='p-1 text-sm whitespace-pre-wrap'>
                                        {t('sheet.context.no_header_alert')}
                                    </p>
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
                    </HoverCardContent>
                </HoverCard>
            </div>

        </div >
    )
}
