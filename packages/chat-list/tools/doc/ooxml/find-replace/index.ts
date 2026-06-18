import { ChatState, ITool } from "chat-list/types/plugin";
import { buildChatMessage } from "chat-list/utils";
import { Replace } from 'lucide-react';
import * as ooxmlApi from 'chat-list/utils/ooxml-tools';
import { fetchAndParseOoxml, writebackOoxml } from '../utils';

export const func = async ({
  find_text = '',
  replace_text = '',
  scope = 'all',
  explain = '',
  context
}: {
  find_text: string,
  replace_text: string,
  scope: string,
  explain: string,
  context: ChatState
}) => {
  const { appendMsg } = context;

  if (!find_text) return 'Error: find_text is required.';
  if (replace_text === undefined) return 'Error: replace_text is required.';

  const resMsg = buildChatMessage(explain, 'text');
  appendMsg(resMsg);

  let handle: ReturnType<typeof ooxmlApi.parseOoxml> | null = null;
  try {
    handle = await fetchAndParseOoxml();

    const { plainText, mappings } = ooxmlApi.extractText(handle);
    const matches = ooxmlApi.findMappingsByText(mappings, find_text);

    if (matches.length === 0) {
      return `No occurrences of "${find_text}" found in the document.`;
    }

    let replacements = 0;
    const scopeLimit = scope === 'first' ? 1 : Infinity;

    for (const m of matches) {
      if (replacements >= scopeLimit) break;

      // Read the current full text of the matched node
      const nodes = ooxmlApi.queryOoxml(handle, m.nodePath);
      if (nodes.length === 0) continue;

      const currentText = nodes[0].textContent;
      if (currentText.includes(find_text)) {
        const newText = currentText.replace(find_text, replace_text);
        ooxmlApi.replaceText(handle, m.nodePath, newText);
        replacements++;
      }
    }

    await writebackOoxml(handle);

    const scopeDesc = scope === 'first' ? 'first occurrence' : `${replacements} occurrence(s)`;
    return `Replaced ${scopeDesc} of "${find_text}" with "${replace_text}".`;
  } catch (error: any) {
    return `Failed to find/replace text: ${error.message}`;
  } finally {
    if (handle) {
      ooxmlApi.disposeHandle(handle);
    }
  }
};

export default {
  type: 'function',
  name: 'find_replace_text',
  icon: Replace,
  description: "Find and replace plain text in the document. Only matches w:t text nodes — formula content inside OMath (m:t) is NOT matched. Returns the number of replacements made. For formula manipulation or style changes, use run_ooxml_code instead.",
  parameters: {
    "type": "object",
    "properties": {
      "find_text": {
        "type": "string",
        "description": "The exact text to find. Case-sensitive. Only matches plain text (w:t), NOT formula content inside OMath. Use run_ooxml_code if you need case-insensitive, regex, or formula matching."
      },
      "replace_text": {
        "type": "string",
        "description": "The text to replace each occurrence with."
      },
      "scope": {
        "type": "string",
        "enum": ["all", "first"],
        "description": "'all' (default): replace every occurrence. 'first': replace only the first occurrence."
      },
      "explain": {
        "type": "string",
        "description": "Short explanation of what you are replacing and why."
      }
    },
    "required": ["find_text", "replace_text", "explain"]
  },
  func
} as unknown as ITool;
