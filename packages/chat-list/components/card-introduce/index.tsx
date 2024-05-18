import React from 'react';
import useChatState from 'chat-list/hook/useChatState'

import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import sheetApi from '@api/sheet';
import Button from '../button';

interface IToolListProps {
    className?: string;
}

const GOOGLE_GPT_FUNCTIONS_EXAMPLE = [`=SALLY_ASK("gpt-3.5-turbo","What's your name?")`, `=SALLY_GPT3(A1,"Extract info ...")`, `=SALLY_GPT4(A1,A2,"Generate proposals ...")`]
const GOOGLE_GPT_FUNCTIONS = ['SALLY_ASK', 'SALLY_GPT3', 'SALLY_GPT4']

const OFFICE_GPT_FUNCTIONS_EXAMPLE = [`=SL.ASK("gpt-3.5-turbo","What's your name?")`, `=SL.GPT3(A1,"Extract info ...")`, `=SL.GPT4(A1,A2,"Generate proposals ...")`]
const OFFICE_GPT_FUNCTIONS = ['SL.ASK', 'SL.GPT3', 'SL.GPT4']


const GPT_FUNCTION: { [x: string]: { name: string, functions: string[], examples: string[] } } = {
    google: {
        name: 'Google',
        functions: GOOGLE_GPT_FUNCTIONS,
        examples: GOOGLE_GPT_FUNCTIONS_EXAMPLE
    },
    office: {
        name: 'Office',
        functions: OFFICE_GPT_FUNCTIONS,
        examples: OFFICE_GPT_FUNCTIONS_EXAMPLE
    }
}

export default function ToolList(props: IToolListProps) {
    const { className } = props;
    const { t } = useTranslation(['base', 'tool']);
    const { plugin, setAgentTools, platform } = useChatState();
    const onSelect = (id: string) => {
        setAgentTools([{ id, name: id, enable: true }]);
    }
    const onSelectFunction = async (func: string) => {
        await sheetApi.insertText(func)
    }
    const formula = GPT_FUNCTION[platform] || GPT_FUNCTION['google']

    return (
        <div className='flex flex-col text-sm '>
            <p className='markdown py-1'>
                {t('sheet.agent.sally.choose_tool')}
            </p>
            <div className='grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1'>
                {
                    plugin.tools?.map((id) => {
                        return (
                            <div
                                className='w-full p-1 rounded-full border text-center font-bold hover:bg-gray-100 cursor-pointer whitespace-nowrap overflow-hidden text-ellipsis'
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
            {
                formula && (
                    <>
                        <p className=' py-1 mt-4'>
                            {t('sheet.agent.sally.choose_formula')}{formula?.functions.join(', ')}
                        </p>
                        <div className='grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1'>
                            {
                                formula?.examples.map((item, index) => {
                                    return (
                                        <Button key={index} icon={ArrowLeft} variant='outline'
                                            iconClassName='absolute top-2 left-2 group-hover:-translate-x-1 transition-all'
                                            className='relative group rounded-full sm:w-auto font-bold'
                                            onClick={onSelectFunction.bind(null, item)}
                                        >
                                            <span className='ml-2  whitespace-nowrap overflow-hidden text-ellipsis'>{item}</span>
                                        </Button>
                                    )
                                })
                            }
                        </div>

                    </>
                )
            }
        </div>

    )
}
