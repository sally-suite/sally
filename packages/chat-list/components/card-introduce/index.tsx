import React, { useState } from 'react';
import useChatState from 'chat-list/hook/useChatState'

import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import { IAgentToolItem } from 'chat-list/types/plugin';
import sheetApi from '@api/sheet';

interface IToolListProps {
    className?: string;
}

const GPT_FUNCTIONS = [`=SL.GPT3("What's your name?")`, `=SL.GPT3(A1,"Extract info ...")`, `=SL.GPT3(A1,A2,"Generate proposals ...")`]

export default function ToolList(props: IToolListProps) {
    const { className } = props;
    const { t } = useTranslation(['base', 'tool']);
    const { plugin, setAgentTool, agentTools, setAgentTools } = useChatState();
    const onSelect = (id: string) => {
        // plugin.tools.forEach((id) => {
        //     console.log(id)
        //     setAgentTool(id, false);
        // })
        // const list = plugin.tools?.map((id) => {
        //     return { ...item, enable: false }
        // });
        setAgentTools([{ id, name: id, enable: true }]);
        // setTimeout(() => {
        //     setAgentTool(id, true);
        // }, 1000)
        // setAgentTool(id, true);
    }
    const onSelectFunction = async (func: string) => {
        await sheetApi.insertText(func)
    }

    return (
        <div className='flex flex-col text-sm '>
            <p className='markdown py-1'>
                {t('sheet.agent.sally.choose_tool')}
            </p>
            <div className='grid grid-cols-2 gap-2 mt-1'>
                {
                    plugin.tools?.map((id) => {
                        return (
                            <div
                                className='w-full p-1 rounded-full border text-center hover:bg-gray-100 cursor-pointer'
                                key={id}
                                onClick={onSelect.bind(null, id)}
                            >
                                {t(`tool:${id}`)}
                            </div>
                        )
                    })
                }
                {/* {
                    plugin.agents?.map((id) => {
                        return (
                            <div
                                className='w-full p-1 rounded-full border text-center hover:bg-gray-100 cursor-pointer'
                                key={id}
                                onClick={onSelect.bind(null, id)}
                            >
                                @{t(`agent.${id}`)}
                            </div>
                        )
                    })
                } */}
            </div>
            <p className=' py-1 mt-4'>
                {t('sheet.agent.sally.choose_formula')}
            </p>
            <div className='grid grid-cols-1 gap-2 mt-1'>
                {
                    GPT_FUNCTIONS?.map((item, index) => {
                        return (
                            <div
                                className='flex flex-row items-center w-full p-1 relative justify-center rounded-full border hover:bg-gray-100 hover:scale-1 cursor-pointer'
                                key={index}
                                onClick={onSelectFunction.bind(null, item)}
                            >
                                <span className=' absolute top-1/2 left-2 -translate-y-1/2 '>
                                    <ArrowLeft height={16} width={16} />
                                </span>
                                <span className='ml-2'>{item}</span>
                            </div>
                        )
                    })
                }
            </div>

        </div>

    )
}
