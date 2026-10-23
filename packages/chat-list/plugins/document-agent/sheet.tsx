import { DocumentAgentBase } from './document-agent-base';
import instruction from 'chat-list/plugins/sally-sheet/promps/instruction.md';

class SheetDocumentAgent extends DocumentAgentBase {
  readonly documentDocType = 'sheet' as const;
  instruction = instruction;
  tools = [
    'get_values_by_range',
    'set_values_by_range',
    'code_interpreter',
    'create_pivot_table',
    'create_pivot_chart',
    'get_pivot_tables',
    'create_slicer',
    'search',
    'get_page_content',
    'create_slide',
  ];
}

export default new SheetDocumentAgent();
