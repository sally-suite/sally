import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, LucideMousePointerSquareDashed, RefreshCw, X } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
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
    const plugin = useAgentStore((s) => s.plugin);
    const dataContextItems = useComposerStore((s) => s.dataContextItems);
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const removeDataContextItemByType = useComposerStore((s) => s.removeDataContextItemByType);
    const messages = useSessionStore((s) => s.messages);
    const { value: contextType, setValue: setContextType } = useLocalStore<'sample' | 'full'>('sheet-context-type', 'sample');

    const { t } = useTranslation(['base']);
    const [address, setAddress] = useState('');
    const lastAddress = useRef({ address: '' });
    const updatingRef = useRef(false);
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
            if (focusTimer.current) {
                clearTimeout(focusTimer.current);
            }
            focusTimer.current = setTimeout(() => {
                focusTimer.current = null;
                updateContext(contextType);
            }, 300);
        }
        window.addEventListener('focus', update);
        document.addEventListener('focusin', update);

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