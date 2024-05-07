
import React, { useEffect, useState } from 'react'
import { AlertCircle, Signpost } from 'lucide-react';
import Button from '../button'
import { getHeaderList } from 'chat-list/service/sheet';
import { buildChatMessage } from 'chat-list/utils';
import CardCheckHeader from 'chat-list/components/card-check-header'
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import { useTranslation } from 'react-i18next';
import sheetApi from '@api/sheet'
import './index.less';
import Tooltip from '../tooltip';

const memStore: any = {
    init: false,
    status: 'uncheck',
    heads: [],
    questions: []
}
export default function CheckContext({ className = '' }: { className?: string }) {
    const [status, setStatus] = useState<'uncheck' | 'running' | 'success' | 'failed' | 'suggest'>(memStore.status);
    const [questions, setQuestions] = useState<string[]>(memStore.questions);
    const { appendMsg } = useChatState();
    const { t } = useTranslation(['base']);

    const checkContext = async () => {
        try {
            setStatus('running')
            setQuestions([])
            const { row, col, colNum, rowNum } = await sheetApi.getRowColNum();
            if (row == 1 && col == 1 && colNum == 1 && rowNum == 1) {
                setStatus('uncheck');
                return;
            }

            const heads = await getHeaderList();
            if (heads.length <= 0 || (heads.filter(p => !p).length / heads.length) >= 0.5) {
                setStatus('failed');
                appendMsg(buildChatMessage(<CardCheckHeader status={'failed'} heads={heads} />, 'card', 'assistant'));
            } else {
                appendMsg(buildChatMessage(<CardCheckHeader status={'success'} heads={heads} />, 'card', 'assistant'));
                setStatus('success');
            }
        } catch (e) {
            setStatus('failed');
            appendMsg(buildChatMessage(<CardCheckHeader status={'failed'} heads={[]} />, 'card', 'assistant'));
        }
    }


    const checkHeader = async () => {
        await checkContext();
    }

    const init = async () => {
        if (!memStore.init) {
            memStore.init = true;
            await checkHeader();
        }
    }
    useEffect(() => {
        init();
    }, [])

    memStore.status = status;
    memStore.questions = questions;
    return (
        <div className={cn('flex flex-col items-start p-0 relative', className)}>
            <div className=' absolute left-0 bottom-0 z-20'>
                <div className={cn(
                    'text-gray-500 z-20 cursor-pointer transition-all pointer-events-auto',
                )}>
                    {
                        status === 'uncheck' && (
                            <Tooltip tip={t('sheet.context.check_data_tip')}>
                                <Button className='context-button' variant='ghost'
                                    icon={Signpost}
                                    onClick={checkHeader}
                                >
                                    {t('sheet.context.check_data')}
                                </Button>
                            </Tooltip>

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
                            <Tooltip tip={t('sheet.context.check_data_tip')}>
                                <Button icon={Signpost}
                                    className='group context-button'
                                    variant='ghost'
                                    onClick={checkHeader}
                                >
                                    {
                                        t('sheet.context.check_data')
                                    }
                                </Button>
                            </Tooltip>

                        )
                    }
                    {
                        status === 'failed' && (
                            <Tooltip tip={t('sheet.context.check_data_tip')}>
                                <Button icon={AlertCircle}
                                    className='context-button text-red-500 ' variant='ghost'
                                    onClick={checkHeader}
                                >
                                    {t('sheet.context.retry')}
                                </Button>
                            </Tooltip>
                        )
                    }
                </div>
            </div>
        </div >
    )
}
