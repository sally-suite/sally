import { ChatState, ITool } from "chat-list/types/plugin";
import { buildChatMessage } from "chat-list/utils";
import { Code2 } from 'lucide-react';
import * as ooxmlApi from 'chat-list/utils/ooxml-tools';
import { fetchAndParseOoxml } from '../utils';

export const func = async ({
  node_path = '',
  explain = '',
  context
}: {
  node_path: string,
  explain: string,
  context: ChatState
}) => {
  const { appendMsg } = context;

  if (!node_path) return 'Error: node_path is required. Use nodePath from get_ooxml_map or read_ooxml.';

  if (explain) {
    const resMsg = buildChatMessage(explain, 'text');
    appendMsg(resMsg);
  }

  let handle: ReturnType<typeof ooxmlApi.parseOoxml> | null = null;
  try {
    handle = await fetchAndParseOoxml();
    if (!handle) return 'Error: Failed to parse document OOXML.';

    const rawXml = ooxmlApi.serializeNode(handle, node_path);
    const ooxml = ooxmlApi.stripNoiseAttrs(rawXml);

    return JSON.stringify({
      type: 'ooxml_node',
      node_path,
      ooxml,
      usageHint: "To modify this OOXML (e.g. add tracked changes, restructure runs, manipulate formulas), use run_ooxml_code to edit the DOM directly, or use insert_ooxml + deleteNode for insert/delete operations.",
    });
  } catch (error: any) {
    return `Failed to get node OOXML: ${error.message}`;
  } finally {
    if (handle) {
      ooxmlApi.disposeHandle(handle);
    }
  }
};

export default {
  type: 'function',
  name: 'get_node_ooxml',
  icon: Code2,
  description: "Get the raw OOXML markup of a specific node (paragraph, run, table, etc.) by its nodePath. Use this when you need to inspect or edit a paragraph's full structure — including OMath formulas, run properties, formatting, and tracked changes — before modifying it. The returned OOXML shows the complete XML of that node, which you can analyze and then modify via insert_ooxml + deleteNode, or run_ooxml_code. Use sparingly: OOXML is verbose, prefer get_ooxml_map / read_ooxml for overview and only call this for the specific nodes you intend to edit.",
  parameters: {
    "type": "object",
    "properties": {
      "node_path": {
        "type": "string",
        "description": "The exact nodePath to retrieve OOXML for. Use nodePath values from get_ooxml_map or read_ooxml. Examples: 'w:body/w:p[3]' (a paragraph), 'w:body/w:p[3]/w:r[2]' (a specific run), 'w:body/w:tbl[1]' (a table)."
      },
      "explain": {
        "type": "string",
        "description": "Short explanation of what you are inspecting and why."
      }
    },
    "required": ["node_path", "explain"]
  },
  func
} as unknown as ITool;
