import { ChatState, ITool } from "chat-list/types/plugin";
import { buildChatMessage } from "chat-list/utils";
import { FileSearch } from 'lucide-react';
import * as ooxmlApi from 'chat-list/utils/ooxml-tools';
import { fetchAndParseOoxml } from '../utils';

export const func = async ({
  keywords = '',
  sample_interval = 20,
  xpath = '',
  explain = '',
  context
}: {
  keywords: string,
  sample_interval: number,
  xpath: string,
  explain: string,
  context: ChatState
}) => {
  const { appendMsg } = context;

  if (explain) {
    const resMsg = buildChatMessage(explain, 'text');
    appendMsg(resMsg);
  }

  let handle: ReturnType<typeof ooxmlApi.parseOoxml> | null = null;
  try {
    handle = await fetchAndParseOoxml();
    if (!handle) return 'Error: Failed to parse document OOXML.';

    // ── document map ────────────────────────────────────────
    if (!xpath) {
      const keywordList = keywords
        ? keywords.split(',').map(k => k.trim()).filter(Boolean)
        : [];

      const map = ooxmlApi.getOoxmlMap(handle, {
        sampleInterval: sample_interval,
        keywords: keywordList,
      });

      return JSON.stringify({
        type: 'ooxml_map',
        stats: map.stats,
        headings: map.headings,
        paragraphs: map.paragraphs,
        tables: map.tables,
        images: map.images,
        samples: map.samples,
        keywordLocations: map.keywordLocations,
        plainText: map.plainText,
        usage: map.usageHint,
      });
    }

    // ── xpath query ─────────────────────────────────────────
    const results = ooxmlApi.queryOoxml(handle, xpath);
    return JSON.stringify({
      type: 'xpath',
      xpath,
      count: results.length,
      results: results.map(r => ({
        nodeName: r.nodeName,
        textContent: r.textContent.substring(0, 500),
        nodePath: r.nodePath,
      })),
    });
  } catch (error: any) {
    return `Failed to query document: ${error.message}`;
  } finally {
    if (handle) {
      ooxmlApi.disposeHandle(handle);
    }
  }
};

export default {
  type: 'function',
  name: 'get_ooxml_map',
  icon: FileSearch,
  description: "Get a structural map of the current document's OOXML. Returns all paragraphs with their nodePath anchors, headings (Title through Heading6), tables, images, and plain text. Supports comma-separated keyword lookup that returns nodePath locations with suggested read ranges. Also supports custom XPath queries for advanced inspection. Use this first to understand document structure — the returned nodePaths are exact anchor points for read_ooxml and insert_ooxml.",
  parameters: {
    "type": "object",
    "properties": {
      "keywords": {
        "type": "string",
        "description": "Comma-separated keywords to locate. Returns the nodePath and surrounding range for each match (max 5 per keyword). Example: 'Abstract,Introduction,Conclusion'."
      },
      "sample_interval": {
        "type": "integer",
        "description": "Interval for paragraph sampling (every N paragraphs). Default: 20."
      },
      "xpath": {
        "type": "string",
        "description": "Optional custom XPath query for advanced inspection. When provided, returns matching nodes with their nodePaths instead of the full map. Example: '//w:p[w:pPr/w:pStyle[@w:val=\"Heading1\"]]'."
      },
      "explain": {
        "type": "string",
        "description": "Short explanation of what you are looking for and why."
      }
    },
    "required": ["explain"]
  },
  func
} as unknown as ITool;
