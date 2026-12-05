import React from 'react';

import { createRoot } from 'react-dom/client';
import App from 'chat-list/pages/side/index.content';
import { init } from 'chat-list/service/log';
import 'chat-list/components/icon/svg-icons-register';
import 'chat-list/assets/css/global.css';
import 'chat-list/assets/css/common.less';
import 'chat-list/assets/css/markdown.less';
import 'chat-list/locales/i18n';
import { TooltipProvider } from 'chat-list/components/ui/tooltip';
import { SALLY_ROOT_TAG, SALLY_ROOT_ID } from 'chat-list/config/side';

export default function Main() {
    return (
        <React.StrictMode>
            <TooltipProvider>
                <App />
            </TooltipProvider>
        </React.StrictMode>
    );
}

export const render = async () => {
    init();

    const container = document.createElement('div');
    container.id = SALLY_ROOT_TAG;
    container.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            z-index: 2147483647;
            display: block;
            width: 320px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.1);
            border-radius: 8px;
            overflow: hidden;
        `;

    const shadow = container.attachShadow({ mode: 'open' });
    const reactMountPoint = document.createElement('div');
    reactMountPoint.id = SALLY_ROOT_ID;
    shadow.appendChild(reactMountPoint);
    document.body.appendChild(container);

    const mount = shadow.querySelector(`#${SALLY_ROOT_ID}`);
    if (!mount) return;
    const root = createRoot(mount);
    root.render(React.createElement(Main));
};