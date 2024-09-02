import React, { useMemo } from 'react';
import useChatState from 'chat-list/hook/useChatState'

import { useTranslation } from 'react-i18next'
import promptSetting from 'chat-list/plugins/sally-slide/prompt'
import CardTranslate from 'chat-list/components/card-translate-doc';
import { buildChatMessage } from 'chat-list/utils';
import api from '@api/doc'

interface IToolListProps {
    className?: string;
}


export default function ToolList(props: IToolListProps) {
    const { className } = props;
    const { t } = useTranslation(['base', 'tool']);
    const { plugin, setAgentTools, chat, appendMsg, setTyping, setPlaceholder, showMessage } = useChatState();
    const tooList = useMemo(() => {
        return [
            {
                code: 'translate',
                name: t('doc.translate', 'Translate'),
                tip: t('doc.tip.translate', 'Translate selected text'),
                icon: 'translate',
            },
            {
                code: 'summarize',
                name: t('doc.summarize', 'Summarize'),
                tip: t('doc.tip.summarize', 'Summarize selected text'),
                icon: '',
            },
            {
                code: 'optimize',
                name: t('doc.optimize', 'Optimize'),
                tip: t('doc.tip.optimize', 'Optimize selected text'),
                icon: '',
            },
            {
                code: 'contine_write',
                name: t('doc.contine_write', 'Contine writing'),
                tip: t('doc.tip.contine_writ', 'Contine write selected text'),
                icon: '',
            },
            {
                code: 'make_longer',
                name: t('doc.make_longer', 'Expand'),
                tip: t('doc.tip.make_longer', 'Make selected text longer'),
                icon: '',
            },
            {
                code: 'make_shorter',
                name: t('doc.make_shorter', 'Shorten'),
                tip: t('doc.tip.make_shorter', 'Make selected text shorter'),
                icon: '',
            },
            {
                code: 'make_titles',
                name: t('doc.make_titles', 'Make titles'),
                tip: t('doc.tip.make_titles', 'Make titles for document'),
                icon: '',
            }]
    }, []);
    const onSelect = (id: string) => {
        const tip = t(`tool:${id}.tip`, '');
        setPlaceholder(tip);
        setAgentTools([{ id, name: id, enable: true }]);
    }

    const callTool = async (item: any) => {
        // setResult('')
        if (item.code == 'translate') {
            appendMsg(buildChatMessage(
                <CardTranslate
                    onTranslate={(text) => {
                        appendMsg(buildChatMessage(text, 'text', 'assistant'))
                    }}
                />, 'card'));
        } else {
            setTyping(true)
            const prompt = (promptSetting as any)[item.code];
            const text = await api.getSelectedText();
            if (!text) {
                appendMsg(buildChatMessage(t('doc.no_text_selected'), 'text', 'assistant'))
                return;
            }
            const msg = showMessage('', 'assistant');
            await chat({
                stream: true,
                temperature: 0.7,
                messages: [
                    {
                        role: 'user',
                        content: `${prompt}\n\nUSER INPUT:\n${text}\n\nOUTPUT:`
                    }]
            }, (done, result) => {
                if (!result.content) {
                    return;
                }
                msg.update(result.content);
            });
        }
    }

    return (
        <div className='flex flex-col text-sm mb-96'>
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
            </div>
            <p className=' py-1 mt-4'>
                {t('doc.agent.sally.choose_tool')}
            </p>
            <div className='grid grid-cols-1 gap-2 mt-1'>
                <div className='grid grid-cols-2 sm:grid-cols-4 gap-1 mt-2  justify-items-center'>
                    {
                        tooList.map((tool, i) => {
                            return (
                                <div
                                    className='w-full p-1 rounded-full border text-center hover:bg-gray-100 cursor-pointer'
                                    key={i}
                                    onClick={callTool.bind(null, tool)}
                                >
                                    {t(`doc.${tool.code}`)}
                                </div>
                            )
                        })
                    }
                </div>
            </div>

        </div>

    )
}
