
import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, LucideMousePointerSquareDashed, HelpCircle, X } from 'lucide-react';
import sheetApi from '@api/sheet';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import { useTranslation } from 'react-i18next';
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
    const { setDataContext, dataContext, messages, plugin } = useChatState();
    //const { value: contextType, setValue: setContextType } = useLocalStore<'sample' | 'full'>('sheet-context-type', 'sample');
    // const [contextType, setContextType] = useState<'address' | 'sample'>('sample')
    const contextType = plugin.memory.length > 0 ? 'address' : 'sample';
    const { t } = useTranslation(['base']);
    const [address, setAddress] = useState('');
    const lastAddress = useRef({ address: '' });

    const onDeselect = async () => {
        setDataContext('');
    };
    const initEvent = async () => {
        return sheetApi?.registSelectEvent?.(async () => {
            if (plugin.memory.length > 0) {
                updateContext('address');
                return;
            }
            updateContext('sample');
        });
    };

    const updateContext = async (contextType: 'address' | 'sample' = 'sample') => {
        try {
            setStatus('running');

            const sheetInfo = await sheetApi.getSheetInfo();

            if (!sheetInfo) {
                return;
            }
            const address = sheetInfo.activeRange.split('!')[1];

            if (lastAddress.current.address == address) {
                setStatus('success');
                return;
            }

            lastAddress.current.address = address;
            setAddress(address);
            if (contextType == 'sample') {
                setDataContext(JSON.stringify(sheetInfo, null, 2));
            } else {
                const info = {
                    activeRange: sheetInfo.activeRange,
                    filePath: sheetInfo.filePath,
                }
                setDataContext(JSON.stringify(info, null, 2));
            }
            setStatus('success');
        } finally {
            setStatus('success');
        }
    };

    const init = async () => {
        await updateContext(contextType);
        const unregist = await initEvent();
        return unregist;
    };

    useEffect(() => {
        const unregist = init();
        return () => {
            if (unregist) {
                unregist.then((unreg: any) => {
                    unreg?.();
                });
            }
        };
    }, []);


    useEffect(() => {
        if (messages.length == 0) {
            lastAddress.current.address = '';
            updateContext('sample');
        }
    }, [messages]);

    if (!dataContext) {
        return null;
    }

    return (
        <div className={cn('flex flex-row items-center h-6 mb-1 px-1 w-auto text-sm bg-white dark:bg-black border-b dark:border-slate-800 justify-start sm:w-auto  rounded-t-sm relative', className)}>
            <div
                className='flex flex-row items-center text-sm ml-1 space-x-1 cursor-pointer flex-1 overflow-hidden'
                onClick={() => {
                    updateContext(contextType)
                }}
            >

                <LucideMousePointerSquareDashed className='h-4 w-4 dark:text-slate-400' />
                <span className='dark:text-slate-400'>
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
                        'h-4 w-4 dark:text-slate-400',
                        status == 'running' ? "rotate" : ""
                    )} />
                </span>
            </div>
            {/* <Tooltip
                align='end'
                className='shrink-0'
                tip={(
                    <div className='w-60 text-sm'>
                        <h3 className=' font-semibold mb-1'>
                            {t('sheet.context.sample_data')}
                        </h3>
                        <p className='text-gray-600 mb-2'>
                            {t('sheet.context.sample_data_tip')}
                        </p>
                        <p className='text-gray-600 mb-3'>
                            {t('sheet.context.sample_data_suggestion')}
                        </p>
                        <h3 className=' font-semibold mb-1'>
                            {t('sheet.context.full_data')}
                        </h3>
                        <p className='text-gray-600 mb-2'>
                            {t('sheet.context.full_data_tip')}
                        </p>
                        <p className='text-gray-600 mb-2'>
                            {t('sheet.context.full_data_suggestion')}
                        </p>
                    </div>
                )}>

            </Tooltip> */}
            {/* <div className='flex flex-row items-center space-x-1 pr-1 ' onClick={conContextTypeChange}>
                <span className=' cursor-pointer shrink-0 whitespace-nowrap' >{contextType == 'sample' ? t('sheet.context.sample_data') : t('sheet.context.full_data')}</span>
                <Tooltip
                    align='end'
                    className='shrink-0'
                    tip={(
                        <div className='w-60 text-sm'>
                            <h3 className=' font-semibold mb-1'>
                                {t('sheet.context.sample_data')}
                            </h3>
                            <p className='text-gray-600 mb-2'>
                                {t('sheet.context.sample_data_tip')}
                            </p>
                            <p className='text-gray-600 mb-3'>
                                {t('sheet.context.sample_data_suggestion')}
                            </p>
                            <h3 className=' font-semibold mb-1'>
                                {t('sheet.context.full_data')}
                            </h3>
                            <p className='text-gray-600 mb-2'>
                                {t('sheet.context.full_data_tip')}
                            </p>
                            <p className='text-gray-600 mb-2'>
                                {t('sheet.context.full_data_suggestion')}
                            </p>
                        </div>
                    )}>
                    <HelpCircle className='text-gray-500 ml-1 cursor-pointer' height={16} width={16} />
                </Tooltip>
                <div
                    className={cn('flex flex-row items-center justify-center h-4 w-4 shrink-0 rounded-full border border-primary cursor-pointer')}
                >
                    <div className={cn(
                        'rounded-full bg-primary transition-all duration-300 ease-in-out',
                        contextType == 'sample' ? 'h-1 w-1' : 'h-4 w-4'
                    )}></div>
                </div>
            </div> */}

            <span className='cursor-pointer mr-1' onClick={onDeselect}>
                <X height={16} width={16} className='text-gray-500 dark:text-slate-400' />
            </span>
        </div >
    );
}
