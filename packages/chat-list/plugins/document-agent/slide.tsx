import { DocumentAgentBase } from './document-agent-base';
import instruction from 'chat-list/plugins/sally-slide/prompt/instruction.md';

class SlideDocumentAgent extends DocumentAgentBase {
  readonly documentDocType = 'slide' as const;
  instruction = instruction;
  tools = [
    'search',
    'get_slides_overview',
    'get_slide_detail',
    'get_selection',
    'get_page_content',
    'create_slide',
    'edit_slide',
  ];
}

export default new SlideDocumentAgent();
