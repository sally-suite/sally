import { DocumentAgentBase } from './document-agent-base';
import instruction from 'chat-list/plugins/sally-sheet/promps/instruction.md';
import discussionToolGuide from './prompt/discussion-tool.md';

class SheetDocumentAgent extends DocumentAgentBase {
  readonly documentDocType = 'sheet' as const;
  instruction = `${instruction}\n\n${discussionToolGuide}`;
  tools = [
    'get_document_discussion',
    'get_values_by_range',
    'set_values_by_range',
    'code_interpreter',
    'create_pivot_table', 
    'create_pivot_chart', 
    'get_pivot_tables',
    'search',
    'get_page_content',
  ];
}

export default new SheetDocumentAgent();
