/**
 * 移动端登录壳。
 *
 * 为什么必须单独做这个变体：移动端一旦切到「未登录」的企业端 Profile，AppGate 会直接渲染
 * 全屏登录页，而企业端切换器挂在左菜单（nav-left）里 —— 此时菜单根本不在 DOM 上，
 * 用户就被锁死在这个企业端，既改不了地址也切不回别的企业端。
 * 所以在登录卡片上方再挂一个切换器，保证任何状态下都能切换企业端。
 */
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import LoginPanelEnter, { AuthMode } from './index.enter';
import ServerSwitcher from 'chat-list/components/nav-left/server-switcher';

type ILoginPanelProps = React.ComponentProps<typeof LoginPanelEnter>;

export default function LoginPanelMobile(props: ILoginPanelProps) {
    const { t } = useTranslation('base');
    const [mode, setMode] = useState<AuthMode>('login');

    // compact 形态是嵌在设置弹窗里的，那会儿左菜单本来就在，不重复挂切换器。
    if (props.compact) {
        return <LoginPanelEnter {...props} />;
    }

    return (
        <div className="w-full min-h-screen flex flex-col items-center justify-center gap-3 px-4 py-6 overflow-y-auto">
            <div className="w-full max-w-[320px] min-w-[250px]">
                <ServerSwitcher />
            </div>
            <div className="w-full max-w-[320px] min-w-[250px] p-6 rounded-lg border shadow-sm bg-white dark:bg-secondary space-y-4">
                <h2 className="text-lg font-semibold text-center">
                    {mode === 'login' ? t('common.enter.login') : t('common.enter.register')}
                </h2>
                <LoginPanelEnter
                    {...props}
                    compact
                    onModeChange={(next: AuthMode) => {
                        setMode(next);
                        props.onModeChange?.(next);
                    }}
                />
            </div>
        </div>
    );
}
