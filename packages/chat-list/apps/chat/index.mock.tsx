/**
 * MOCK 专用 enterprise 路由（含 slide-api-test 路径）。MOCK=true 时替代 index.enter.tsx。
 */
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
import DocumentWorkspacePage from 'chat-list/pages/document-workspace';
import DocumentSharePage from 'chat-list/pages/document-share';
import { ProjectUrlSync } from 'chat-list/hook/useProjectUrlSync';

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
import History from 'chat-list/pages/history';
import ProjectJoinPage from 'chat-list/pages/project-join/index';
import Main from 'chat-list/components/main';
import AgentStore from 'chat-list/pages/agent-store';

/** Enterprise chat shell: project-URL sync + persistent left nav.
 *  When used as a route layout it renders <Outlet />; when used standalone
 *  it renders the provided children. */
const EnterpriseChatLayout = ({ children }: { children?: React.ReactNode }) => (
    <>
        <ProjectUrlSync />
        <ChatLayout>{children}</ChatLayout>
    </>
);

const router = createHashRouter(
    [
        {
            path: '/',
            element: <EnterpriseChatLayout />,
            children: [
                { index: true, element: <ChatWorkspace editorOpenMode="external" /> },
                { path: 'skills', element: <SkillsWorkspace /> },
                { path: 'files', element: <ProjectFilesWorkspace /> },
                { path: ':agent/*', element: <ChatWorkspace editorOpenMode="external" /> },
            ],
        },
        // Project-scoped routes: `/p/{backend}:{sourceId}:{id}` (legacy numeric
        // `/p/:id` still decodes as remote for enterprise doc links). Must
        // mirror the desk route shape — otherwise `/p/{ref}/skills|files`
        // falls through to the `/` catch-all `:agent/*` and bounces home.
        {
            path: '/p/:projectRef',
            children: [
                {
                    index: true,
                    element: (
                        <EnterpriseChatLayout>
                            <ChatWorkspace editorOpenMode="external" />
                        </EnterpriseChatLayout>
                    ),
                },
                {
                    path: 'skills',
                    element: (
                        <EnterpriseChatLayout>
                            <SkillsWorkspace />
                        </EnterpriseChatLayout>
                    ),
                },
                {
                    path: 'files',
                    element: (
                        <EnterpriseChatLayout>
                            <ProjectFilesWorkspace />
                        </EnterpriseChatLayout>
                    ),
                },
                {
                    path: 'edit/:fileRef',
                    element: <DocumentWorkspacePage />,
                },
                {
                    path: 'edit/:fileRef/slide-api-test',
                    element: <DocumentWorkspacePage initialSidebarPanel="slide-api" />,
                },
            ],
        },
        {
            path: '/share/d/:token',
            element: <DocumentSharePage />,
        },
        {
            path: '/share/d/:token/edit',
            element: <DocumentWorkspacePage />,
        },
        {
            path: '/share/d/:token/edit/slide-api-test',
            element: <DocumentWorkspacePage initialSidebarPanel="slide-api" />,
        },
        {
            path: '/project/join/:projectId',
            element: <ProjectJoinPage />,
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
            element: <History />,
        },
        {
            path: '/agent-store',
            element: <AgentStore />,
        },
        {
            path: '/prompt-manage',
            element: <PromptManage />,
        },
        {
            path: '/skill-manage',
            element: <SkillManage />,
        },
        {
            path: '/skill-store',
            element: <SkillStorePage />,
        },
        {
            path: '/models',
            element: <Models />,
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
                    element: <Models />,
                },
                {
                    path: 'add-in-office',
                    element: <OfficeManifest />,
                },
                {
                    path: 'add-in-wps',
                    element: <WpsAddinPage />,
                },
                {
                    path: 'memories',
                    element: <Memories />,
                },
                {
                    path: 'config',
                    element: <Config />,
                },
                {
                    path: 'licenses',
                    element: <Licenses />,
                },
            ],
        },
    ],
    {
        basename: '/',
    },
);

export const render = () => {
    init();
    const container: any = document.getElementById('root');
    const root = createRoot(container);
    root.render(<Main router={router} docType="chat" plugins={plugins} />);
};
