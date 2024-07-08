
import React, { useEffect, useState } from 'react'
import { AlertCircle, Grid3X3, Signpost } from 'lucide-react';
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
import ToolList from '../tool-list';

const memStore: any = {
    init: false,
    status: 'uncheck',
    heads: [],
    questions: []
}
let timer: NodeJS.Timeout;
export default function CheckContext({ className = '' }: { className?: string }) {
    const [status, setStatus] = useState<'uncheck' | 'running' | 'success' | 'failed' | 'suggest'>(memStore.status);
    const [questions, setQuestions] = useState<string[]>(memStore.questions);
    const { appendMsg } = useChatState();
    const { t } = useTranslation(['base']);
    const [address, setAddress] = useState('');

    const checkContext = async () => {
        try {
            setStatus('running')
            setQuestions([])

            const address = await sheetApi.getRangeA1Notation();
            setAddress(address)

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
    const getAddress = async () => {
        setStatus('running')
        const address = await sheetApi.getRangeA1Notation();
        setAddress(address)
        setStatus('success')
    }
    const loopAddress = async () => {
        timer = setTimeout(async () => {
            const address = await sheetApi.getRangeA1Notation();
            setAddress(address)
            await loopAddress()
        }, 1000)
    }
    const init = async () => {
        // if (!memStore.init) {
        //     memStore.init = true;
        //     // await getAddress();

        // }
        await loopAddress()
    }
    useEffect(() => {
        // init();
        return () => {
            if (timer) {
                clearTimeout(timer)
            }
        }
    }, [])

    memStore.status = status;
    memStore.questions = questions;
    return (
        <div className={cn('flex flex-row items-start p-0 relative', className)}>
            <div className={cn(
                'text-gray-500 z-20 cursor-pointer transition-all pointer-events-auto',
            )}>
                {
                    status === 'uncheck' && (
                        <Tooltip tip={t('sheet.context.check_data_tip')}>
                            <Button className='context-button' variant='ghost'
                                icon={Grid3X3}
                                onClick={checkHeader}
                            >
                                {address || t('sheet.context.check_data')}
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
                            <Button icon={Grid3X3}
                                className='group context-button'
                                variant='ghost'
                                onClick={checkHeader}
                            >
                                {
                                    address || t('sheet.context.check_data')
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
        </div >
    )
}
