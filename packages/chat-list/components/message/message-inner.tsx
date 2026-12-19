import { cn } from 'chat-list/lib/utils';
import { IChatMessage } from 'chat-list/types/message';
import Typing from 'chat-list/components/typing';
import React, { useEffect, useState, memo } from 'react';
import ErrorBoundary from 'chat-list/components/error-boundary';
import { useTranslation } from 'react-i18next';
import IconButton from 'chat-list/components/icon-button';
import { Check, Copy, Edit2, GitFork, Plus } from 'lucide-react';
import { Textarea } from '../ui/textarea';
import { Button } from '../ui/button';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useActiveRunStatus } from 'chat-list/store/chat-core/run-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { buildHtml, copyByClipboard, removeMentions, uuid } from 'chat-list/utils';
import PromptFormModal from '../prompt-manage/PromptFormModal';

export interface MessageProps {
    message: IChatMessage;
    timestamp: string;
    renderMessageContent?: (msg: IChatMessage) => React.ReactNode;
    /** Document room: hide add-prompt / copy / edit row (actions live in renderMessageContent). */
    hideUserQuickActions?: boolean;
    /** Mobile build: hide tree branch picker on user bubbles (fork lives on cards). */
    hideTreeFork?: boolean;
}

const Message: React.FC<MessageProps> = memo(({ message, timestamp, renderMessageContent, hideUserQuickActions = false, hideTreeFork = false }: MessageProps) => {
    const [isVisible, setIsVisible] = useState(false);
    const [isEdit, setIsEdit] = useState(false)
    const [content, setContent] = useState(message.content)
    const textareaRef = React.useRef<HTMLTextAreaElement>(null);
    const messages = useSessionStore((s) => s.messages);
    const resetList = useSessionStore((s) => s.resetList);
    const viewMode = useSessionStore((s) => s.viewMode);
    const chatTree = useSessionStore((s) => s.chatTree);
    const plugin = useAgentStore((s) => s.plugin);
    const { status } = useActiveRunStatus();
    const { t } = useTranslation(['base']);
    const [copyOk, setCopyOk] = React.useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const isLast = messages[messages.length - 1]?._id === message._id;
    const isStreaming = status == 'processing' && isLast && message.role === 'assistant';
    const savePrompt = () => {
        setModalOpen(true);
    }
    const onEdit = () => {
        setContent(message.content)
        setIsEdit(true)
    };
    const onSend = () => {
        if (chatTree && chatTree.nodes && chatActions.getNodeIdByMsgId && chatActions.switchBranch) {
            const turnNodeId = chatActions.getNodeIdByMsgId(message._id);
            if (turnNodeId) {
                const turnNode = chatTree.nodes[turnNodeId];
                const targetNodeId = turnNode?.parentId || turnNodeId;
                chatActions.switchBranch(targetNodeId);
                setTimeout(() => {
                    chatActions.sendMsg({
                        ...message,
                        _id: uuid(),
                        content
                    });
                }, 300);
                setIsEdit(false);
                return;
            }
        }
        const index = messages.findIndex(p => p._id == message._id);
        const newMessages = messages.slice(0, index);
        resetList(newMessages);

        const mindex = plugin.memory.findIndex(p => p.key == message._id);
        if (mindex > -1) {
            plugin.memory = plugin.memory.slice(0, mindex);
        }
        setTimeout(() => {
            chatActions.sendMsg({
                ...message,
                content
            });
        }, 300);
        setIsEdit(false);
    }
    const handleClick = async () => {
        const result = removeMentions(content);
        const html = await buildHtml(result);

        await copyByClipboard(result, html);
        setCopyOk(true);
        setTimeout(() => {
            setCopyOk(false);
        }, 1000);
    };
    // Mount fade-in only. Must NOT depend on `timestamp`: streaming updates
    // refresh createdAt (makeMsg defaults to Date.now() when the payload has
    // none), which would clear and restart this timer on every delta and keep
    // the bubble at opacity-0 until the stream ends.
    useEffect(() => {
        const timer = setTimeout(() => setIsVisible(true), 50);
        return () => clearTimeout(timer);
    }, []);

    useEffect(() => {
        if (isEdit && textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            if (textareaRef.current.scrollHeight > 300) {
                textareaRef.current.style.height = '300px';
            } else {
                textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
            }
        }
    }, [content, isEdit])

    if (message.type === 'typing') {
        return (
            <div className={cn([
                "message",
                message.position,
                "transition-[transform,opacity] duration-300 ease-out",
                isVisible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
            ])}>
                <div className='message-main'>
                    <div className='message-inner'>
                        <Typing />
                    </div>
                </div>
            </div>
        );
    }

    return (
        <>
            <div
                data-message-id={message._id ? String(message._id) : undefined}
                className={cn([
                "message",
                message.position,
                "transition-[transform,opacity] duration-300 ease-out",
                isVisible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
            ])}>
                <div className='message-main group'>
                    {
                        !isEdit && (
                            <div className='message-inner'>
                                <ErrorBoundary
                                    resetKeys={[message.content]}
                                    fallback={isStreaming ? <div className='bubble text whitespace-pre-wrap'>{message.content}</div> : null}
                                >
                                    {renderMessageContent ? renderMessageContent(message) : <p>{message.content}</p>}
                                </ErrorBoundary>
                            </div>
                        )
                    }

                    {
                        isEdit && (
                            <div className='message-inner p-2 bubble w-full'>
                                <Textarea
                                    ref={textareaRef}
                                    rows={1}
                                    style={{ width: '100%' }}
                                    value={content}
                                    onChange={(e) => {
                                        setContent(e.target.value)
                                    }}
                                />
                                <div className='w-full flex flex-row space-x-1 mt-2 justify-end'>
                                    <Button
                                        size='sm'
                                        variant='outline'
                                        onClick={() => {
                                            setIsEdit(false)
                                        }}
                                    >
                                        {t('common.cancel')}
                                    </Button>
                                    <Button
                                        size='sm'
                                        variant='default'
                                        onClick={onSend}
                                    >
                                        {t('common.send')}
                                    </Button>
                                </div>
                            </div>
                        )
                    }

                    {
                        (message.type === 'text' && message.role === 'user' && !isEdit && !hideUserQuickActions) && (
                            <div className='mt-1 flex flex-row items-center space-x-1 invisible group-hover:visible'>
                                <IconButton
                                    title={t('common.add_prompt')}
                                    onClick={savePrompt}
                                    className='ml-0 w-auto sm:w-auto px-1 h-6'
                                    icon={Plus}
                                >
                                </IconButton>
                                <IconButton
                                    onClick={handleClick}
                                    className='ml-0 w-auto sm:w-auto px-1 h-6'
                                    icon={(
                                        copyOk ? Check : Copy
                                    )}
                                >
                                </IconButton>
                                <IconButton
                                    onClick={onEdit}
                                    className='ml-1 w-auto sm:w-auto px-1 h-6'
                                    icon={Edit2}
                                />
                                {!hideTreeFork && viewMode === 'tree' && message.role === 'user' && chatActions.switchBranch && (
                                    <IconButton
                                        title="在树形视图中选中此节点"
                                        onClick={() => chatActions.switchBranch(message._id)}
                                        className='ml-1 w-auto sm:w-auto px-1 h-6'
                                        icon={GitFork}
                                    />
                                )}
                            </div>
                        )
                    }

                </div>
            </div>
            {
                modalOpen && (
                    <PromptFormModal
                        open={modalOpen}
                        initialData={{
                            id: '',
                            name: (typeof message.content === 'string' ? message.content : '').substring(0, 10),
                            prompt: typeof message.content === 'string' ? message.content : ''
                        }}
                        onClose={() => setModalOpen(false)}
                        onSuccess={() => {
                            chatActions.loadPrompts();
                            setModalOpen(false);
                        }}
                    />
                )
            }
        </>
    );
});

Message.displayName = 'Message';

export default Message;