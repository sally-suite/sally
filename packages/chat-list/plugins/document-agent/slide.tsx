import { DocumentAgentBase } from './document-agent-base';
import instruction from 'chat-list/plugins/sally-slide/prompt/instruction.md';
import discussionToolGuide from './prompt/discussion-tool.md';

class SlideDocumentAgent extends DocumentAgentBase {
  readonly documentDocType = 'slide' as const;
  instruction = `${instruction}\n\n${discussionToolGuide}`;
  tools = [
    'get_document_discussion',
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
