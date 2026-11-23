import React from 'react';

import { createRoot } from 'react-dom/client';
import { plugins } from 'chat-list/plugins/chat';
import { init } from 'chat-list/service/log';
import { createHashRouter, Navigate } from 'react-router-dom';
import 'chat-list/components/icon/svg-icons-register';
import 'chat-list/assets/css/global.css';
import 'chat-list/assets/css/common.less';
import 'chat-list/assets/css/chatui-theme.less';
import 'chat-list/assets/css/editor.less';
import 'chat-list/assets/css/markdown.less';

import CreateAgent from 'chat-list/pages/create-agent';
import ChatLayout from 'chat-list/pages/chat/layout';
import ChatWorkspace from 'chat-list/pages/chat/chat-workspace';
import SkillsWorkspace from 'chat-list/pages/chat/skills-workspace';
import ProjectFilesWorkspace from 'chat-list/pages/chat/project-files-workspace';

import 'chat-list/locales/i18n';
import PythonEditor from 'chat-list/pages/python-editor';
import Jupyter from 'chat-list/pages/jupyter';
import PromptManage from 'chat-list/pages/prompt-manage';
import SkillManage from 'chat-list/pages/skill-manage';
import SkillStorePage from 'chat-list/pages/skill-store';
import Models from 'chat-list/pages/models';
import Admin from 'chat-list/pages/admin';
import Memories from 'chat-list/pages/memories';
import Config from 'chat-list/pages/config';
import Licenses from 'chat-list/pages/licenses';
import OfficeManifest from 'chat-list/pages/add-in-office';
import WpsAddinPage from 'chat-list/pages/add-in-wps';
// import PPTRender from 'chat-list/pages/ppt-render';
import History from 'chat-list/pages/history';
import Main from 'chat-list/components/main';
import AgentStore from 'chat-list/pages/agent-store';

const chatChildren = [
    { index: true, element: <ChatWorkspace /> },
    { path: 'skills', element: <SkillsWorkspace /> },
    { path: 'files', element: <ProjectFilesWorkspace /> },
    { path: ':agent/*', element: <ChatWorkspace /> },
];

const router = createHashRouter(
    [
        {
            path: '/',
            element: <ChatLayout />,
            children: chatChildren,
        },
        // Project-scoped chat: `/p/{backend}:{sourceId}:{id}` (and its
        // skills/files/agent sub-routes). The URL is the single source of
        // truth for the active project; ChatLayout mounts ProjectUrlSync to
        // keep the store in sync. `/` is an alias for the default local project.
        {
            path: '/p/:projectRef',
            element: <ChatLayout />,
            children: chatChildren,
        },
        {
            path: '/create-agent',
            element: <CreateAgent />,
        },
        {
            path: '/setting/:id',
            element: <CreateAgent />,
        },
        {
            path: '/python-editor',
            element: <PythonEditor />,
        },
        {
            path: '/jupyter',
            element: <Jupyter />,
        },
        {
            path: '/history/:agent',
            element: <History />
        },
        // {
        //     path: '/ppt-editor',
        //     element: <PPTRender />,
        // },
        {
          path: '/agent-store',
          element: <AgentStore />,
        },
        {
            path: '/prompt-manage',
            element: <PromptManage />
        },
        {
            path: '/skill-manage',
            element: <SkillManage />
        },
        {
            path: '/skill-store',
            element: <SkillStorePage />
        },
        {
            path: '/models',
            element: <Models />
        },
        {
            path: '/admin',
            element: <Admin />,
            children: [
                {
                    index: true,
                    element: <Navigate to="/admin/models" replace />,
                },
                {
                    path: 'models',
                    element: <Models />
                },
                {
                    path: 'add-in-office',
                    element: <OfficeManifest />
                },
                {
                    path: 'add-in-wps',
                    element: <WpsAddinPage />
                },
                // {
                //     path: 'skills',
                //     element: <Skills />
                // },
                {
                    path: 'memories',
                    element: <Memories />
                },
                {
                    path: 'config',
                    element: <Config />
                },
                {
                    path: 'licenses',
                    element: <Licenses />
                },
            ]
        },
    ],
    {
        basename: '/',
    }
);


export const render = () => {
    init();
    const container: any = document.getElementById('root');
    const root = createRoot(container); // createRoot(container!) if you use TypeScript
    root.render(<Main router={router} docType="chat" plugins={plugins} />);
};