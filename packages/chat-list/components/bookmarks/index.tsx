import useChatState from 'chat-list/hook/useChatState';
import React, { useEffect, useState } from 'react';
import api from '@api/index';
import ChatHeader from 'chat-list/components/header';
import { useNavigate, useParams } from 'react-router-dom'
import ReactMarkdown from 'chat-list/components/markdown';
import MessageList from 'chat-list/components/message-list';
import { IChatMessage } from 'chat-list/types/message';
import { cn } from 'chat-list/lib/utils';
import IconButton from '../icon-button';
import CopyButton from '../copy-button'
import { Trash } from 'lucide-react';
import Button from '../button';
import Loading from '../loading';
// import plugins from '../trans-box/plugins';

export default function BookMarks() {
    const [list, setList] = useState([])
    const navigate = useNavigate();
    const params = useParams();
    const [current, setCurrent] = useState(params.agent)
    const [loading, setLoading] = useState(true)
    const { docType, plugins } = useChatState();
    const init = async () => {
        setLoading(true);
        const list = await api.getBookmarkList({
            type: docType,
            agent: params.agent
        })
        const msgs = list.map((item: any) => {
            return {
                _id: item.id,
                content: item.data,
                type: 'text',
            }
        })
        setList(msgs)
        setLoading(false);
    }
    const loadMarks = async (agent: string) => {
        setLoading(true);
        setCurrent(agent);
        const list = await api.getBookmarkList({
            type: docType,
            agent
        })
        const msgs = list.map((item: any) => {
            return {
                _id: item.id,
                content: item.data,
                type: 'text',
            }
        })

        setList(msgs)
        setLoading(false);
    }
    const onRemove = async (id: string) => {
        await api.removeBookmark({ id });
        await loadMarks(current)
    }
    function renderMessageContent(msg) {

        const { type, content, text, } = msg;

        let contentNode;


        if (type === 'text') {
            contentNode = (
                <div className="relative bubble text group pb-4">
                    <ReactMarkdown copyContentBtn={false} >{(content || text) + ''}</ReactMarkdown>
                    <div
                        className="absolute bottom-1 right-1 hidden group-hover:flex flex-row items-center"
                    >
                        <div
                            className="flex justify-center items-center w-5 h-5 flex-shrink-0 border bg-white rounded"

                        >
                            <CopyButton content={content} />
                        </div>
                        <IconButton
                            onClick={onRemove.bind(null, msg._id)}
                            className='ml-1'
                            icon={Trash}
                        />
                    </div>
                </div>

            );
        }

        return contentNode;
    }
    const onBack = () => {
        navigate(-1)
    }
    useEffect(() => {
        init();
    }, [])
    if (loading) {
        return (
            <div className='flex flex-col flex-1 overflow-y-auto bg-white'>
                <ChatHeader onBack={onBack} title="Bookmarks" />
                <div className='flex flex-row space-x-1 space-y-1 text-sm px-2 py-1 flex-wrap w-full'>
                    <div className={cn(
                        'px-2 py-1 rounded-md bg-gray-100 text-center cursor-pointer ',
                        current === 'all' && ' bg-primary text-white'
                    )}
                        onClick={loadMarks.bind(null, 'all')}
                    >
                        All
                    </div>
                    {
                        plugins.map((plg) => {
                            return (
                                <div key={plg.action} className={cn(
                                    'px-2 py-1 rounded-md bg-gray-100 text-center cursor-pointer',
                                    current === plg.action && ' bg-primary text-white'
                                )}
                                    onClick={loadMarks.bind(null, plg.action)}
                                >
                                    {plg.name}
                                </div>
                            )
                        })
                    }
                </div>
                <Loading className='h-40' />
            </div>
        )
    }
    return (
        <div className='flex flex-col flex-1 overflow-y-auto bg-white h-screen'>
            <ChatHeader onBack={onBack} title="Bookmarks" />
            <div className='flex flex-row space-x-1 space-y-1 text-sm px-2 py-1 flex-wrap w-full'>
                <div className={cn(
                    'px-2 py-1 rounded-md bg-gray-100 text-center cursor-pointer',
                    current === 'all' && ' bg-primary text-white'
                )}
                    onClick={loadMarks.bind(null, 'all')}
                >
                    All
                </div>
                {
                    plugins.map((plg) => {
                        return (
                            <div key={plg.action} className={cn(
                                'px-2 py-1 rounded-md bg-gray-100 text-center cursor-pointer',
                                current === plg.action && ' bg-primary text-white'
                            )}
                                onClick={loadMarks.bind(null, plg.action)}
                            >
                                {plg.name}
                            </div>
                        )
                    })
                }
            </div>
            {/* <MessageList
                className='flex-1 flex flex-col overflow-auto'

                messages={list}
                renderMessageContent={renderMessageContent}
            /> */}
            <div className='message-list pb-14 flex-1 flex flex-col space-y-2 p-2 overflow-auto'>
                {
                    list.map((item) => {
                        return (
                            <div key={item.id}>
                                {renderMessageContent(item)}
                            </div>
                        )
                    })
                }
            </div>
            {
                list.length === 0 && <div className='flex justify-center items-center h-full'>No Bookmarks</div>
            }
        </div>
    )
}
