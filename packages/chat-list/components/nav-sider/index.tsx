import React from 'react';
import Icon from 'chat-list/components/icon';
import { useSiteConfig } from 'chat-list/store/siteConfig';
import { Plus } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import { IChatPlugin } from 'chat-list/types/plugin';
import Avatar from '../avatars';
import { cn } from 'chat-list/lib/utils';
import { useNavigate } from 'react-router-dom';
import Tooltip from 'chat-list/components/tooltip';

/**
 * 左侧导航栏：展示 Agent 列表与「新建 Agent」入口（/create-agent）
 */
const LeftNavigation = () => {
    const { plugins, plugin, setPlugin, resetList, messages, setMode, } = useChatState();
    const { siteConfig } = useSiteConfig();
    const navigate = useNavigate();

    const onSelect = (plg: IChatPlugin) => {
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
        navigate('/create-agent');
    };

    return (
        <div className="flex flex-col h-full overflow-y-auto w-10 dark:bg-gray-900 dark:text-gray-300">
            <div className="flex flex-row justify-center items-center w-full h-10 ">
                <a
                    href={siteConfig.domainName || 'https://www.sally.bot/'}
                    target='_blank'
                    rel="noreferrer"
                    title={siteConfig.siteName && siteConfig.domainName ? siteConfig.siteName : undefined}
                >
                    {
                        siteConfig.siteLogo ? (
                            <img
                                src={siteConfig.siteLogo}
                                alt="logo"
                                style={{
                                    height: 20,
                                    width: 20,
                                    objectFit: 'contain',
                                }}
                            />
                        ) : (
                            <Icon
                                name="logo"
                                style={{
                                    height: 20,
                                    width: 20,
                                }}
                            />
                        )
                    }
                </a>
            </div>
            <div className="p-0 flex-1 overflow-auto">
                {plugins.map((item) => {
                    return (
                        <div key={item.conversationId} className={cn(
                            'flex flex-row items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer w-full h-10',
                            plugin.action == item.action ? 'bg-gray-100 dark:bg-gray-700' : ''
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
                    'flex flex-row items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer w-full h-10'
                )}
                    onClick={onCreate}
                >
                    <Avatar icon={Plus} height={20} width={20} />
                </div>
            </div>
        </div>
    );
};

export default LeftNavigation;
