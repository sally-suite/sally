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
export default function CheckContext({ className = '' }: { className?: string }) {
    const [status, setStatus] = useState<'uncheck' | 'running' | 'success' | 'failed' | 'suggest'>(memStore.status);
    const { plugin, dataContextItems, mergeDataContextItems, removeDataContextItemByType, messages } = useChatState();
    const { value: contextType, setValue: setContextType } = useLocalStore<'sample' | 'full'>('sheet-context-type', 'sample');

    const { t } = useTranslation(['base']);
    const [address, setAddress] = useState('');
    const lastAddress = useRef({ address: '' });
    // 标记 updateContext 是否正在执行，避免并发重查询
    const updatingRef = useRef(false);
    // 焦点事件防抖定时器
    const focusTimer = useRef<any>(null);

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
        // 防止并发执行：上一次查询未结束时忽略本次触发
        if (updatingRef.current) {
            return;
        }
        updatingRef.current = true;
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
            updatingRef.current = false;
            setStatus('success');
        }
    };

    const conContextTypeChange = () => {
        lastAddress.current.address = '';
        setContextType(contextType == 'sample' ? 'full' : 'sample');
        updateContext(contextType == 'sample' ? 'full' : 'sample');
    };

    useEffect(() => {
        if (messages.length == 0) {
            lastAddress.current.address = '';
            updateContext(contextType);
        }
    }, [messages, contextType]);

    useEffect(() => {
        function update() {
            // 防抖：窗口焦点连续触发时只执行最后一次，避免频繁全量查询
            if (focusTimer.current) {
                clearTimeout(focusTimer.current);
            }
            focusTimer.current = setTimeout(() => {
                focusTimer.current = null;
                updateContext(contextType);
            }, 300);
        }
        // 设置焦点事件监听器：
        //   window 'focus'  —— 整个窗口从其它窗口切回（例如从 OnlyOffice 编辑器独立窗口回来）
        //   document 'focusin' —— 点击聊天输入框等面板内元素（同页嵌入时点击输入框不触发 window focus）
        window.addEventListener('focus', update);
        document.addEventListener('focusin', update);

        // 清理函数，在组件卸载时移除监听器和防抖定时器
        return () => {
            if (focusTimer.current) {
                clearTimeout(focusTimer.current);
                focusTimer.current = null;
            }
            window.removeEventListener('focus', update);
            document.removeEventListener('focusin', update);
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