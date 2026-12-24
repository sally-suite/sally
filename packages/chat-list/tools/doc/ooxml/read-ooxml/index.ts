import { ChatState, ITool } from "chat-list/types/plugin";
import { buildChatMessage } from "chat-list/utils";
import { BookOpen } from 'lucide-react';
import * as ooxmlApi from 'chat-list/utils/ooxml-tools';
import { fetchAndParseOoxml } from '../utils';

export const func = async ({
  start_node_path = '',
  end_node_path = '',
  around_keyword = '',
  context_paragraphs = 50,
  explain = '',
  context
}: {
  start_node_path: string,
  end_node_path: string,
  around_keyword: string,
  context_paragraphs: number,
  explain: string,
  context: ChatState
}) => {
  const { appendMsg } = context;

  if (explain) {
    const resMsg = buildChatMessage(explain, 'text');
    appendMsg(resMsg);
  }

  if (!start_node_path && !end_node_path && !around_keyword) {
    return 'Error: Provide at least one of: start_node_path + end_node_path (range), or around_keyword (keyword jump). Use get_ooxml_map first to find nodePaths and keywords.';
  }

  let handle: ReturnType<typeof ooxmlApi.parseOoxml> | null = null;
  try {
    handle = await fetchAndParseOoxml();
    if (!handle) return 'Error: Failed to parse document OOXML.';

    const result = ooxmlApi.readOoxml(handle, {
      startNodePath: start_node_path || null,
      endNodePath: end_node_path || null,
      aroundKeyword: around_keyword || null,
      contextParagraphs: context_paragraphs,
      returnMetadata: true,
    });

    if (!result.success) {
      return `Error: ${result.error}${result.suggestion ? `\nSuggestion: ${result.suggestion}` : ''}`;
    }

    return JSON.stringify({
      type: 'ooxml_read',
      content: result.content,
      metadata: result.metadata,
      paragraphs: result.paragraphs,
      usageHint: "To inspect a paragraph's full OOXML markup (runs, OMath, formatting, tracked changes), call get_node_ooxml with the paragraph's nodePath.",
    });
  } catch (error: any) {
    return `Failed to read document: ${error.message}`;
  } finally {
    if (handle) {
      ooxmlApi.disposeHandle(handle);
    }
  }
};

export default {
  type: 'function',
  name: 'read_ooxml',
  icon: BookOpen,
  description: "Read a portion of the document's OOXML content by nodePath range or keyword. Returns anchor-format text like '[w:body/w:p[3]|Heading1] paragraph text...' where each line starts with its nodePath anchor. The returned nodePaths can be used directly as target_path in insert_ooxml. Use after get_ooxml_map to read specific sections. Supports two modes: (1) range mode with start_node_path + end_node_path to read a specific span, (2) keyword mode with around_keyword to jump to the first match with surrounding context.",
  parameters: {
    "type": "object",
    "properties": {
      "start_node_path": {
        "type": "string",
        "description": "Start reading from this paragraph nodePath (inclusive). Get nodePaths from get_ooxml_map. Example: 'w:body/w:p[3]'. Use with end_node_path to define a range."
      },
      "end_node_path": {
        "type": "string",
        "description": "Stop reading at this paragraph nodePath (inclusive). Get nodePaths from get_ooxml_map."
      },
      "around_keyword": {
        "type": "string",
        "description": "Jump to content around the first occurrence of this keyword. Returns context_paragraphs before and after. Case-insensitive. Use this when you know what topic you're looking for but not the exact nodePath."
      },
      "context_paragraphs": {
        "type": "integer",
        "description": "Number of paragraphs of context on each side when using around_keyword. Default: 50."
      },
      "explain": {
        "type": "string",
        "description": "Short explanation of what you are reading and why."
      }
    },
    "required": ["explain"]
  },
  func
} as unknown as ITool;
