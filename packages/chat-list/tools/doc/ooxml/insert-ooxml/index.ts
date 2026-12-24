import { ChatState, ITool } from "chat-list/types/plugin";
import { buildChatMessage } from "chat-list/utils";
import { PlusSquare } from 'lucide-react';
import * as ooxmlApi from 'chat-list/utils/ooxml-tools';
import { fetchAndParseOoxml, writebackOoxml } from '../utils';

export const func = async ({
  target_path = '',
  position = 'after',
  ooxml_fragment = '',
  explain = '',
  context
}: {
  target_path: string,
  position: string,
  ooxml_fragment: string,
  explain: string,
  context: ChatState
}) => {
  const { appendMsg } = context;

  if (!target_path) return 'Error: target_path is required.';
  if (!ooxml_fragment) return 'Error: ooxml_fragment is required.';

  if (explain) {
    const resMsg = buildChatMessage(explain, 'text');
    appendMsg(resMsg);
  }

  let handle: ReturnType<typeof ooxmlApi.parseOoxml> | null = null;
  try {
    handle = await fetchAndParseOoxml();

    // Validate target path before attempting insertion
    const targetNode = ooxmlApi.resolveNodeByPath(handle, target_path);
    if (!targetNode) {
      return `Error: Target node not found at path "${target_path}". Use query_document_text (mode: 'structure') to get valid node paths.`;
    }

    const validPositions = ['before', 'after', 'append-child', 'prepend-child'];
    if (!validPositions.includes(position)) {
      return `Error: Invalid position "${position}". Must be one of: ${validPositions.join(', ')}.`;
    }

    ooxmlApi.insertFragment(
      handle,
      target_path,
      position as 'before' | 'after' | 'append-child' | 'prepend-child',
      ooxml_fragment
    );

    await writebackOoxml(handle);

    return `Content inserted successfully at ${position} "${target_path}".`;
  } catch (error: any) {
    return `Failed to insert OOXML: ${error.message}`;
  } finally {
    if (handle) {
      ooxmlApi.disposeHandle(handle);
    }
  }
};

export default {
  type: 'function',
  name: 'insert_ooxml',
  icon: PlusSquare,
  description: "Insert OOXML content at a specific position in the document. Use target_path from query_document_text results as the anchor point. Supports inserting paragraphs, formula content (OMath), tables, and any valid OOXML fragment. The fragment is parsed with all document namespaces available (w, r, m, a, wp, etc.), so OMath formulas and complex Word elements work automatically. For inserting before a paragraph, set position='before' and use the paragraph's nodePath as target. For content with tracked changes, wrap runs in w:ins/w:del.",
  parameters: {
    "type": "object",
    "properties": {
      "target_path": {
        "type": "string",
        "description": "The exact node path to insert relative to. Use nodePath values returned by query_document_text. Examples: 'w:body/w:p[3]' (insert relative to paragraph 3), 'w:body/w:p[3]/w:r[1]' (insert relative to a specific run)."
      },
      "position": {
        "type": "string",
        "enum": ["before", "after", "append-child", "prepend-child"],
        "description": "'before'/'after': insert relative to a sibling node (e.g., before/after a paragraph). 'append-child'/'prepend-child': add as a child of the target node."
      },
      "ooxml_fragment": {
        "type": "string",
        "description": "The OOXML XML fragment to insert. Can include multiple sibling elements (e.g., multiple w:p paragraphs). All namespaces (w, r, m, a, etc.) are automatically available. For formulas, wrap in w:r and set font to Cambria Math. For tracked changes, wrap in w:ins (w:t for content) or w:del (w:delText for content). For bookmarks, use w:bookmarkStart/w:bookmarkEnd."
      },
      "explain": {
        "type": "string",
        "description": "Short explanation of what content is being inserted and where."
      }
    },
    "required": ["target_path", "position", "ooxml_fragment", "explain"]
  },
  func
} as unknown as ITool;
