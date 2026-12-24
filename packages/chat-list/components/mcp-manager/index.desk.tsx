/**
 * Desk / enter builds: the MCP manager moved from the composer plus-menu to the
 * left-nav `/mcp` workspace page (`components/mcp-panel/*`). This component now
 * renders nothing so composer surfaces keep mounting it harmlessly.
 * Office / mobile builds still resolve the base `index.tsx` dialog.
 */
function MCPManagerAction({
    context: _context,
    showLabel: _showLabel,
    presentation: _presentation,
    menuItemClass: _menuItemClass,
    onMenuAction: _onMenuAction,
}: {
    context?: Partial<any>;
    showLabel?: boolean;
    presentation?: string;
    menuItemClass?: string;
    onMenuAction?: () => void;
}) {
    return null;
}

export default MCPManagerAction;
