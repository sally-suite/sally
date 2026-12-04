import { DocumentAgentBase } from './document-agent-base';
import instruction from 'chat-list/plugins/sally-doc/prompt/instruction.md';
import discussionToolGuide from './prompt/discussion-tool.md';

class DocDocumentAgent extends DocumentAgentBase {
  readonly documentDocType = 'doc' as const;
  instruction = `${instruction}\n\n${discussionToolGuide}`;
  tools = [
    'get_document_discussion',
    'get_document_map',
    'read_document',
    'insert_element',
    'search',
    'get_page_content',
    'append_text_chunk',
    'commit_text_insert',
    'get_comments',
    'reply_to_comments',
    'delete_comments',
    'code_interpreter',
    'delete_element',
    'replace_cell',
    'apply_style',
    'get_style',
    'add_comment',
    'replace_text',
    'ensure_bookmark',
    'add_cross_ref',
    'insert_page_break',
    'set_page_layout',
    'insert_toc',
  ];
}

export default new DocDocumentAgent();
