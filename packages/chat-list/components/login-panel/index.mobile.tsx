/**
 * Mobile login shell. Server switcher lives in nav-left, which is absent on the fullscreen gate
 * login page — embed switcher above the form so users can change enterprise profile while logged out.
 */
import React from 'react';
import LoginPanelEnter from './index.enter';
import ServerSwitcher from 'chat-list/components/nav-left/server-switcher';

type ILoginPanelProps = React.ComponentProps<typeof LoginPanelEnter>;

export default function LoginPanelMobile(props: ILoginPanelProps) {
    if (props.compact) {
        return <LoginPanelEnter {...props} />;
    }

    return (
        <div className="flex min-h-[100dvh] w-full flex-col overflow-y-auto bg-white px-6 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+16px)]">
            <div className="mx-auto flex w-full max-w-sm justify-end">
                <ServerSwitcher />
            </div>
            <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">
                <LoginPanelEnter {...props} compact />
            </div>
        </div>
    );
}
