import React, { useState } from 'react';
import Icon from 'chat-list/components/icon';
import AgentList from 'chat-list/components/agent-list';
import useUserState from 'chat-list/hook/useUserState';

const LeftNavigation = () => {
    const { user } = useUserState();
    const [isOpen, setIsOpen] = useState(false);

    const toggleNavigation = () => {
        setIsOpen(!isOpen);
    };

    const back = () => {
        window.location.href = "/";
    }
    const profile = () => {
        window.location.href = "/profile";
    }

    return (
        <div className="flex flex-col h-full w-64 overflow-y-auto ">
            {/* Logo and New Chat button */}
            <div className="flex justify-between items-center px-4 py-2 ">
                <div className=" flex flex-row items-center cursor-pointer" onClick={back}>
                    <Icon
                        name="logo"
                        style={{
                            height: 28,
                            width: 28,
                        }}
                    />
                    <span className='ml-2'>
                        Sally Chat
                    </span>
                </div>
                <div className="py-2 px-4 rounded focus:outline-none focus:shadow-outline" onClick={toggleNavigation}>

                </div>
            </div>
            <div className="p-0 flex-1">
                <AgentList />
            </div>
            <div className="flex items-center p-4 border-t whitespace-nowrap overflow-hidden text-ellipsis cursor-pointer " onClick={profile}>
                {/* <img className="h-8 w-8 rounded-full" src={user.image} alt="User Avatar" /> */}
                <div className="h-10 w-10 rounded-full flex shrink-0 justify-center items-center border bg-gray-200 text-xl "  >
                    {user.email.charAt(0).toUpperCase()}
                </div>
                <div className="ml-2 whitespace-nowrap overflow-hidden text-ellipsis text-gray-500">
                    {user.email}
                </div>
            </div>
        </div>
    );
};

export default LeftNavigation;
