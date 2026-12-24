import React from 'react';
import { useNavigate } from 'react-router-dom';
import { WorkspaceListSidebarLayout } from 'chat-list/components/workspace-list-sidebar-layout';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatHomePathForProject } from 'chat-list/utils/chat-project-path';
import McpPanelSidebar from 'chat-list/components/mcp-panel/sidebar';
import McpToolsPanel from 'chat-list/components/mcp-panel/tools-panel';
import { useMcpPanel } from 'chat-list/components/mcp-panel/use-mcp-panel';

const MCP_SIDEBAR_WIDTH_KEY = 'sally-mcp-sidebar-width';

/**
 * `/mcp` — connectors (MCP servers) workspace. Left column lists servers,
 * right column shows the selected server's credential form and tools.
 */
export default function McpWorkspace() {
    const navigate = useNavigate();
    const currentProject = useProjectStore((s) => s.currentProject);
    const projectHome = chatHomePathForProject(currentProject || { id: 0, backend: 'local' });
    const panel = useMcpPanel();

    return (
        <WorkspaceListSidebarLayout
            storageKey={MCP_SIDEBAR_WIDTH_KEY}
            sidebar={(
                <McpPanelSidebar
                    panel={panel}
                    onClose={() => navigate(projectHome)}
                />
            )}
            main={<McpToolsPanel panel={panel} />}
        />
    );
}
