
import React, { useEffect, useRef, useState } from 'react'
import { AlertCircle, Signpost } from 'lucide-react';
import Button from '../button'
import { getHeaderList, getValuesByRange } from 'chat-list/service/sheet';
import sheetApi from '@api/sheet'
import { buildChatMessage } from 'chat-list/utils';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import { useTranslation } from 'react-i18next';
import CardCheckHeader from 'chat-list/components/card-check-header'
import AgentPanel from 'chat-list/components/agent-panel'
import './index.less';
import Tooltip from '../tooltip';
import ToolList from '../tool-list';

const memStore: any = {
    init: false,
    status: 'uncheck',
    heads: [],
    questions: []
}


export default function CheckContext({ className = '' }: { className?: string }) {
    const [status, setStatus] = useState<'uncheck' | 'running' | 'success' | 'failed' | 'suggest'>(memStore.status);
    const [questions, setQuestions] = useState<string[]>(memStore.questions);
    const { docType, appendMsg } = useChatState();
    const { t } = useTranslation(['base']);
    const [address, setAddress] = useState('');
    const checkContext = async () => {
        try {
            setStatus('running')
            setQuestions([]);
            const address = await sheetApi.getRangeA1Notation();
            setAddress(address)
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
                appendMsg(buildChatMessage(<CardCheckHeader status={'failed'} heads={heads} />, 'card', 'assistant'));
            } else {
                setStatus('success');
                appendMsg(buildChatMessage(<CardCheckHeader status={'success'} heads={heads} />, 'card', 'assistant'));
            }
        } catch (e) {
            console.log(e.message)
            setStatus('failed');
            appendMsg(buildChatMessage(<CardCheckHeader status={'failed'} heads={[]} />, 'card', 'assistant'));
        }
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
        await checkContext();
    }
    const getAddress = async () => {
        setStatus('running')
        const address = await sheetApi.getRangeA1Notation();
        setAddress(address)
        setStatus('success')
    }
    const init = async () => {
        if (!memStore.init) {
            memStore.init = true;
            await getAddress();
            initEvent();
        }
    }
    useEffect(() => {
        init();
    }, [])

    memStore.status = status;
    memStore.questions = questions;
    return (
        <div className={cn('flex flex-col items-start p-0 relative', className)}>
            <AgentPanel />
            <div className='flex flex-row items-center'>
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
                                    {`${address}`}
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
                            <Button icon={Signpost}
                                className='group context-button'
                                variant='ghost'
                                onClick={checkHeader}
                            >
                                {
                                    address
                                }
                            </Button>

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
                <ToolList />
            </div>

        </div >
    )
}
