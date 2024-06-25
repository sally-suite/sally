import React from 'react';
import useChatState from 'chat-list/hook/useChatState'

import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import sheetApi from '@api/sheet';
import Button from '../button';
import second from 'chat-list/tools'

interface IToolListProps {
    className?: string;
}

const GOOGLE_GPT_FUNCTIONS_EXAMPLE = [`=SALLY_GPT3("What's your name?")`, `=SALLY_GPT4(A2,"Generate proposals ...")`, `=SALLY_EXTRACT(A2,"name")`, `=SALLY_TRANS(A2,"english")`]
const GOOGLE_GPT_FUNCTIONS = ['SALLY_GPT3', 'SALLY_GPT4', 'SALLY_EXTRACT', 'SALLY_TRANS']

const OFFICE_GPT_FUNCTIONS_EXAMPLE = [`=SL.GPT3("What's your name?")`, `=SL.GPT4(A2,"Generate proposals ...")`]
const OFFICE_GPT_FUNCTIONS = ['SL.GPT3', 'SL.GPT4']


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
    const { plugin, setAgentTools, platform, setText, tools, setPlugin, plugins, setPlaceholder } = useChatState();
    const formula = GPT_FUNCTION[platform] || GPT_FUNCTION['google']

    const onSelect = (id: string) => {
        // const tool = tools.find(p => p.name == id);
        const tip = t(`tool:${id}.tip`, '');
        setPlaceholder(tip);
        setAgentTools([{ id, name: id, enable: true }]);
    }
    const onSelectFunction = async (index: number) => {
        await sheetApi.insertText(formula.examples[index])
    }
    const onSelectAgent = (agent: string) => {
        const plg = plugins.find(p => p.action == agent);
        setPlugin(plg)
    }

    return (
        <div className='flex flex-col text-sm mb-96'>
            {/* <p className='markdown py-1'>
                {t('sheet.agent.sally.choose_tool')}
            </p> */}
            <p className='text-base mt-3 mb-1'>
                {t('common.tools', 'Tools')}:
            </p>
            <div className='grid 2xs:grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 gap-2 mt-1'>
                {
                    plugin.tools?.map((id) => {
                        return (
                            <div
                                className='w-full p-1 rounded-full border text-center font-bold cursor-pointer whitespace-nowrap overflow-hidden text-ellipsis select-none hover:bg-gray-100  transform transition-transform duration-200 hover:scale-102 active:scale-[98%]'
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
            <p className='text-base mt-3 mb-1'>
                {t('common.agents', 'Agents')}:
            </p>
            <div className='grid grid-cols-1 sm:grid-cols-1 gap-2 mt-1'>
                {
                    platform === 'google' && (
                        <div
                            className='w-full p-1 rounded-full border text-center font-bold hover:bg-gray-100 cursor-pointer whitespace-nowrap overflow-hidden text-ellipsis transform transition-transform duration-200 hover:scale-102 active:scale-[98%]'

                            onClick={onSelectAgent.bind(null, 'coder')}
                        >
                            Coder: {t("common.edit_data")}
                        </div>
                    )
                }
                {
                    platform === 'office' && (
                        <div
                            className='w-full p-1 rounded-full border text-center font-bold hover:bg-gray-100 cursor-pointer whitespace-nowrap overflow-hidden text-ellipsis transform transition-transform duration-200 hover:scale-102 active:scale-[98%]'

                            onClick={onSelectAgent.bind(null, 'vba')}
                        >
                            VBA: {t("common.generate_vba_code")}
                        </div>
                    )
                }
                <div
                    className='w-full p-1 rounded-full border text-center font-bold hover:bg-gray-100 cursor-pointer whitespace-nowrap overflow-hidden text-ellipsis transform transition-transform duration-200 hover:scale-102 active:scale-[98%]'

                    onClick={onSelectAgent.bind(null, 'python')}
                >
                    Python: {t("common.analyze_data")}
                </div>
            </div>
            {
                platform == 'google' && formula && (
                    <>
                        <p className='text-base mt-3 mb-1'>
                            {t('common.gpt_formulas', 'GPT Formulas')}:
                        </p>
                        <div className='grid grid-cols-2 sm:grid-cols-2 gap-2 mt-1'>
                            {
                                formula?.functions.map((item, index) => {
                                    return (
                                        <Button key={index} icon={ArrowLeft} variant='outline'
                                            iconClassName='absolute top-2 left-2 group-hover:-translate-x-1 transition-all'
                                            className='relative group rounded-full sm:w-auto font-bold transform transition-transform duration-200 hover:scale-102 active:scale-[98%]'
                                            onClick={onSelectFunction.bind(null, index)}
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
