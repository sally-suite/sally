import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, LucideMousePointerSquareDashed, RefreshCw, X } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import { useTranslation } from 'react-i18next';
import sheetApi from '@api/sheet';
import './index.less';
import useLocalStore from 'chat-list/hook/useLocalStore';
import Tooltip from '../tooltip';
import { ISheetInfo } from 'chat-list/types/api/sheet';

const memStore: any = {
    init: false,
    status: 'uncheck',
    heads: [],
    questions: []
};
let timer: NodeJS.Timeout;
export default function CheckContext({ className = '' }: { className?: string }) {
    const [status, setStatus] = useState<'uncheck' | 'running' | 'success' | 'failed' | 'suggest'>(memStore.status);
    const { plugin, dataContextItems, mergeDataContextItems, removeDataContextItemByType, messages } = useChatState();
    const { value: contextType, setValue: setContextType } = useLocalStore<'sample' | 'full'>('sheet-context-type', 'sample');

    const { t } = useTranslation(['base']);
    const [address, setAddress] = useState('');
    const lastAddress = useRef({ address: '' });

    const hasSheetRange = dataContextItems?.some(item => item.type === 'sheet_range');

    const getSelectRangeInfo = async (info: ISheetInfo): Promise<{
        current: string,
        sheets: string[],
        activeRange?: string,
        selectedRangeData?: any[]
    }> => {
        const range = info.activeRange;
        const values = await sheetApi.getValuesByRange(range);
        return {
            current: info.current,
            sheets: info.sheets,
            activeRange: range,
            selectedRangeData: JSON.parse(values)
        }
    };

    const onDeselect = async () => {
        removeDataContextItemByType?.('sheet_range');
    };

    const updateContext = async (contextType: 'sample' | 'full') => {

        try {
            setStatus('running');
            const address = await sheetApi.getRangeA1Notation();
            if (lastAddress.current.address == address) {
                setStatus('success');
                return;
            }

            lastAddress.current.address = address;
            setAddress(address);

            const sheetInfo = await sheetApi.getSheetInfo();
            if (contextType == 'sample') {
                mergeDataContextItems?.([{
                    type: 'sheet_range',
                    data: sheetInfo,
                    hint: 'The user is currently working on this sheet range. Use this data to understand the context of the user\'s request.'
                }]);
            } else {
                const info = await getSelectRangeInfo(sheetInfo);
                mergeDataContextItems?.([{
                    type: 'sheet_range',
                    data: info,
                    hint: 'The user is currently working on this sheet range. Use this data to understand the context of the user\'s request.'
                }]);
            }
            setStatus('success');
        } catch (e) {
            setStatus('failed');
        } finally {
            setStatus('success');
        }
    };

    const loopAddress = async () => {
        timer = setTimeout(async () => {

            if (plugin.memory.length > 0) {
                return;
            }
            // const sheetInfo = await sheetApi.getSheetInfo();
            const address = await sheetApi.getRangeA1Notation();
            // const address = sheetInfo.activeRange;
            if (lastAddress.current.address == address) {
                await loopAddress();
                return;
            }
            lastAddress.current.address = address;
            setAddress(address);

            const sheetInfo = await sheetApi.getSheetInfo();
            // setDataContext(JSON.stringify(sheetInfo, null, 2));
            if (contextType == 'sample') {
                mergeDataContextItems?.([{
                    type: 'sheet_range',
                    data: sheetInfo,
                    hint: 'The user is currently working on this sheet range. Use this data to understand the context of the user\'s request.'
                }]);
            } else {
                const info = await getSelectRangeInfo(sheetInfo);
                mergeDataContextItems?.([{
                    type: 'sheet_range',
                    data: info,
                    hint: 'The user is currently working on this sheet range. Use this data to understand the context of the user\'s request.'
                }]);
            }
            await loopAddress();
        }, 2000);
    };
    const conContextTypeChange = () => {
        lastAddress.current.address = '';
        setContextType(contextType == 'sample' ? 'full' : 'sample');
        updateContext(contextType == 'sample' ? 'full' : 'sample');
    };
    const init = async () => {
        await loopAddress();
    };

    useEffect(() => {
        if (messages.length == 0) {
            lastAddress.current.address = '';
            updateContext(contextType);
        }
    }, [messages, contextType]);

    useEffect(() => {
        function update() {
            updateContext(contextType);
        }
        // 设置焦点事件监听器
        window.addEventListener('focus', update);

        // 清理函数，在组件卸载时移除监听器
        return () => {
            window.removeEventListener('focus', update);
        };
    }, [contextType]);

    if (!hasSheetRange) {
        return null;
    }

    return (
        <div className={cn('flex flex-row items-center h-6 mb-1 px-0 w-auto text-sm bg-white border-b justify-start sm:w-auto  rounded-t-sm relative', className)}>
            <div
                className='flex flex-row items-center text-sm ml-1 space-x-1 cursor-pointer flex-1 overflow-hidden'
                onClick={() => {
                    updateContext(contextType)
                }}
            >

                <LucideMousePointerSquareDashed className='h-4 w-4' />
                <span>
                    {address}
                </span>
                <span className={cn(
                    'border-none cursor-pointer ml-1',
                    status == 'running' ? " text-gray-300" : ""
                )}
                    onClick={() => {
                        updateContext(contextType)
                    }}
                >
                    <RefreshCw className={cn(
                        'h-4 w-4',
                        status == 'running' ? "rotate" : ""
                    )} />
                </span>
            </div>
            <span className='cursor-pointer mr-1' onClick={onDeselect}>
                <X height={16} width={16} className='text-gray-500' />
            </span>
        </div >
    );
}