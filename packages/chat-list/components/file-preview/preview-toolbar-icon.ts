import { getOfvLucideActionIcon } from './lucide-to-ofv';
import type { PreviewToolbarIcon } from './preview-toolbar-types';

export function createPreviewToolbarIcon(
    id: 'share' | 'edit' | 'close' | 'openwith' | 'analyze',
): PreviewToolbarIcon {
    return {
        mount(container) {
            const node = getOfvLucideActionIcon(id);
            container.append(node);
            return { dispose() { node.remove(); } };
        },
    };
}
