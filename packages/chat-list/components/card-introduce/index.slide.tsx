import React, { useEffect, useMemo, useState } from 'react';
import useChatState from 'chat-list/hook/useChatState'

import { useTranslation } from 'react-i18next'
import promptSetting from 'chat-list/plugins/sally-slide/prompt'
import CardTranslate from 'chat-list/components/card-translate-doc';
import { buildChatMessage } from 'chat-list/utils';
import api from '@api/slide'
import commonApi from "@api/index";
import gpt from '@api/gpt'
import Avatar from '../avatars';

import { chatByPrompt } from 'chat-list/service/message';
import { ImageSearchResult } from 'chat-list/types/search';
import { ImageGenerations } from 'chat-list/types/image';
import { IChatPlugin } from 'chat-list/types/plugin';
import { useNavigate } from 'react-router-dom';

interface IToolListProps {
    className?: string;
}

const AGENTS: { [x: string]: string[] } = {
    google: ['translate', 'python', 'coder', 'jupyter'],
    office: ['vision', 'uml', 'formula', 'python']
}

export default function ToolList(props: IToolListProps) {
    const { className } = props;
    const { t } = useTranslation(['base', 'tool']);
    const { plugin, platform, plugins, setMode, setAgentTools, chat, appendMsg, setTyping, setPlaceholder, showMessage } = useChatState();
    const [agents, setAgents] = useState([])
    const navigate = useNavigate();

    const tooList = useMemo(() => {
        return [
            {
                code: 'translate',
                icon: 'translate',
            },
            {
                code: 'summarize',
                icon: '',
            },
            {
                code: 'optimize',
                icon: '',
            },
            {
                code: 'contine_write',
                icon: '',
            },
            {
                code: 'make_longer',
                icon: '',
            },
            {
                code: 'make_shorter',
                icon: '',
            },
            {
                code: 'make_titles',
                icon: '',
            },
            {
                code: 'search_images',
                icon: '',
            },
            {
                code: 'add_emoji',
                icon: '',
            },
            {
                code: 'visualize_as_table',
                icon: '',
            },
            // {
            //     code: 'create_images',
            //     icon: '',
            // }
        ]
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
        } else if (item.code === 'search_images') {
            setTyping(true)
            const text = await api.getSelectedText();
            const result = await chatByPrompt('', 'Help me suggest five keywords based on the following text:\n\n' + text, {
                stream: false,
            });
            const keyword = result.content;
            const results = await commonApi.searchImages({
                keyword,
                num: 5
            }) as ImageSearchResult[];

            const targets = results.filter(p => p.imageUrl);
            if (targets.length == 0) {
                return 'Search result is empty'
            }
            const content = results.map(({ title, imageUrl }) => {
                return `![${title}](${imageUrl})`;
            }).join('\n\n');

            const msg = buildChatMessage(content, 'text', 'assistant');
            appendMsg(msg);

        } else if (item.code === 'create_images') {
            setTyping(true)
            const text = await api.getSelectedText();
            const prompResult = await chatByPrompt('', 'Extract scene, style, characters from the following text::\n\n' + text, {
                stream: false,
            });
            const prompt = prompResult.content;
            const result: ImageGenerations = await gpt.generateImages({
                prompt,
                n: 1,
                style: 'vivid',
                model: 'dall-e-3',
                response_format: 'url'
            });
            if (result?.data?.[0].b64_json) {
                const content = `![image](data:image/png;base64,${result.data[0].b64_json})\n\n**Prompt:**\n\n${result?.data?.[0].revised_prompt}`
                appendMsg(buildChatMessage(content, 'text', 'assistant'));
            } if (result?.data?.[0].url) {
                const content = `![image](${result.data[0].url})\n\n**Prompt:**\n\n${result?.data?.[0].revised_prompt}`
                appendMsg(buildChatMessage(content, 'text', 'assistant'));
            } else {
                appendMsg(buildChatMessage('Failed to generate image', 'text', 'assistant'));
            }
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

    const onSelectAgent = (plg: IChatPlugin) => {
        // const plg = plugins.find(p => p.action == agent);
        // setPlugin(plg)
        setMode(plg.action, plg.mode || 'chat');
        navigate(`/${plg.action}`)
    }

    const init = () => {
        const map = AGENTS[platform] || [];
        const agents = plugins?.filter(p => map.includes(p.action));
        setAgents(agents);
    }

    useEffect(() => {
        init();
    }, [])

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
                                className='flex items-center justify-center py-1 px-1 text-center cursor-pointer rounded-xl border border-slate-200 bg-white select-none hover:bg-slate-100 hover:border-slate-100 transform transition-transform duration-200 hover:scale-102 active:scale-[98%] overflow-hidden'
                                key={id}
                                onClick={onSelect.bind(null, id)}
                            >
                                {t(`tool:${id}`)}
                            </div>
                        )
                    })
                }
            </div>
            <p className='text-base mt-3 mb-1'>
                {t('common.agents', 'Agents')}:
            </p>
            <div className='grid grid-cols-1 sm:grid-cols-1 gap-2 mt-1'>
                {
                    agents.map((plg) => {
                        return (
                            <div
                                className='flex items-center py-2 px-4 cursor-pointer rounded-2xl border border-slate-200 bg-white select-none hover:bg-slate-100 hover:border-slate-100 transform transition-transform duration-200 hover:scale-102 active:scale-[98%] overflow-hidden'

                                key={plg.action}
                                onClick={onSelectAgent.bind(null, plg)}
                            >

                                <div className=' w-9 shrink-0' >
                                    <Avatar icon={plg.icon} />
                                </div>
                                <div className='flex flex-col items-start text-sm overflow-hidden'>
                                    <div className='font-bold text-gray-900 max-w-fit'>
                                        {plg.name}
                                    </div>
                                    <div className=' text-gray-700 w-full overflow-hidden truncate overflow-ellipsis whitespace-nowrap'>
                                        {plg.shortDescription || plg.description}
                                    </div>
                                </div>
                            </div>
                        )
                    })
                }
            </div>
            {/* <p className=' py-1 mt-4'>
                {t('doc.agent.sally.choose_tool')}
            </p>
            <div className='grid grid-cols-1 gap-2 mt-1'>
                <div className='grid grid-cols-2 sm:grid-cols-4 gap-1 mt-2 '>
                    {
                        tooList.map((tool, i) => {
                            return (
                                <div
                                    className='flex items-center justify-center py-1 px-1 text-center cursor-pointer rounded-xl border border-slate-200 bg-white select-none hover:bg-slate-100 hover:border-slate-100 transform transition-transform duration-200 hover:scale-102 active:scale-[98%] overflow-hidden'
                                    key={i}
                                    onClick={callTool.bind(null, tool)}
                                >
                                    {t(`doc.${tool.code}`)}
                                </div>
                            )
                        })
                    }
                </div>
            </div> */}
        </div>

    )
}
