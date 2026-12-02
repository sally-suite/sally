/**
 * 移动端登录壳。
 *
 * 为什么必须单独做这个变体：移动端一旦切到「未登录」的企业端 Profile，AppGate 会直接渲染
 * 全屏登录页，而企业端切换器挂在左菜单（nav-left）里 —— 此时菜单根本不在 DOM 上，
 * 用户就被锁死在这个企业端，既改不了地址也切不回别的企业端。
 * 所以在登录表单上方再挂一个切换器，保证任何状态下都能切换企业端。
 *
 * 全屏布局：登录表单（LoginPanelEnter compact）直接铺满视口，不套圆角卡片弹层；
 * 100dvh 随键盘/工具栏收缩，env(safe-area-inset-*) 适配刘海屏与底部横条
 * （index.mobile.html 已开 viewport-fit=cover）。
 */
import React from 'react';
import LoginPanelEnter from './index.enter';
import ServerSwitcher from 'chat-list/components/nav-left/server-switcher';

type ILoginPanelProps = React.ComponentProps<typeof LoginPanelEnter>;

export default function LoginPanelMobile(props: ILoginPanelProps) {
    // compact 形态是嵌在设置弹窗里的，那会儿左菜单本来就在，不重复挂切换器。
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
