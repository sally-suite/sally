/**
 * Server tool registration entry: importing this module registers all built-in
 * agent-loop tools into the registry. The agent run body refers to tools by
 * name (e.g. ["file_read", "file_map", "shell"]).
 * @module services/agent-loop/tools
 */

// Registration has side effects; every tool module must be imported here.
import './file-read';
import './file-map';
import './file-edit';
import './shell';
import './mark-to-word';
import './pdf-to-image';
import './analyze-image';
import './create-images';
import './siege';
import './browser';
import './pdf-comments';
import './delegate';

/** Tool names exposed to the model by default. */
export const BUILTIN_TOOL_NAMES = [
  'file_read',
  'file_map',
  'file_edit',
  'shell',
  'pdf_to_image',
  'analyze_image',
  'create_images',
  'pdf_list_comments',
  'pdf_add_comments',
  'pdf_remove_comment',
  'delegate',
];
