import React from 'react';
import { Plus } from 'lucide-react';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { IChatPlugin } from 'chat-list/types/plugin';
import Avatar from '../avatars';
import { cn } from 'chat-list/lib/utils';
import { useNavigate } from 'react-router-dom';
import Tooltip from 'chat-list/components/tooltip';

const LeftNavigation = () => {
    const plugins = useAgentStore((s) => s.plugins);
    const plugin = useAgentStore((s) => s.plugin);
    const resetList = useSessionStore((s) => s.resetList);
    const messages = useSessionStore((s) => s.messages);
    const setPlugin = chatActions.setPlugin;
    const setMode = chatActions.setMode;
    const navigate = useNavigate();

    const onSelect = (plg: IChatPlugin) => {
        // console.log(plugin)
        if (plugin) {
            (plugin as any)['messages'] = messages;
        }
        const msgs = (plg as any)['messages'];
        if (msgs) {
            resetList(msgs);
        } else {
            resetList([]);
        }
        setMode(plg.action, plg.mode || 'chat');
        navigate(`/${plg.action}`);
        setPlugin(plg);
    };

    const onCreate = () => {
        navigate('/agent-store');
    };

    return (
        <div className="flex flex-col h-full overflow-y-auto w-10 dark:bg-card dark:text-foreground">
            <div className="p-0 flex-1 overflow-auto">
                {plugins?.map((item) => {
                    return (
                        <div key={item.action} className={cn(
                            'flex flex-row items-center justify-center hover:bg-gray-100 dark:hover:bg-accent cursor-pointer w-full h-10',
                            plugin?.action == item.action ? 'bg-gray-100 dark:bg-muted' : ''
                        )}
                            onClick={onSelect.bind(null, item)}
                        >
                            <Tooltip tip={item.name} align='center' side='left'>
                                <Avatar icon={item.icon} height={24} width={24} />
                            </Tooltip>
                        </div>
                    );
                })}

                <div className={cn(
                    'flex flex-row items-center justify-center hover:bg-gray-100 dark:hover:bg-accent cursor-pointer w-full h-10'
                )}
                    onClick={onCreate}
                >
                    <Avatar icon={Plus} height={20} width={20} />
                </div>
            </div>
            {/* <div className="flex items-center justify-center py-1 border-t dark:border-gray-700 whitespace-nowrap overflow-hidden text-ellipsis cursor-pointer " >
                <div title={user?.email} className="h-6 w-6 rounded-full flex shrink-0 justify-center items-center border dark:border-gray-600 bg-gray-200 dark:bg-muted text-sm dark:text-foreground"  >
                    <a target='_blank' href={`${OFFICIAL_URL}/profile`} rel="noreferrer">
                        {user?.email?.charAt(0).toUpperCase() || ''}
                    </a>
                </div>
            </div> */}
        </div>
    );
};

export default LeftNavigation;
