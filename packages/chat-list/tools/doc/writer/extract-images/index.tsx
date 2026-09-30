import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import description from './description.md';

export const main: ITool['func'] = async ({ anchor, scope }: {
    anchor?: string;
    scope?: 'selection' | 'anchor' | 'all';
}): Promise<any> => {
    if (typeof (docApi as any).extractImages !== 'function') {
        return 'extract_images is not supported in this environment.';
    }
    if (scope === 'anchor' && !anchor) {
        return 'Parameter `anchor` is required when `scope` is "anchor". Example: { "scope": "anchor", "anchor": "§5" }.';
    }
    try {
        const images = await (docApi as any).extractImages({ anchor, scope });
        if (!images || images.length === 0) {
            return 'No image found. Inline pictures in the selection/paragraph are empty, or the document has no images.';
        }
        const md = images.map(img => `![${img.name}](${img.path})`).join('\n\n');
        return `${md}\n\n---\n\n(Hint: The images above are stored in the virtual file system and can be read as image files.)`;
    } catch (e: any) {
        return `Extract images failed: ${e?.message || e}`;
    }
};

export default {
    "name": "extract_images",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "scope": {
                "type": "string",
                "enum": ["selection", "anchor", "all"],
                "description": "Which images to extract: the current selection (default), a specific paragraph by anchor, or the whole document."
            },
            "anchor": {
                "type": "string",
                "description": "Paragraph anchor like \"§5\". Required when scope is \"anchor\"."
            }
        },
        "required": []
    },
    func: main
} as unknown as ITool;