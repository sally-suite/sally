/**
 * Built-in tool catalog per document type (doc / sheet / slide / email ...).
 *
 * The catalog file is the source of truth for WHICH tools exist per type;
 * their enabled/disabled state is persisted in the `tool_configs` DB table
 * (see models/tool_configs.ts and routes/admin-tools.ts). New tools can be
 * added here and will be seeded into the DB on the next catalog sync.
 */
export const DOC_TOOLS = [

  'get_document_map', 'read_document', 'insert_element', 'get_page_content', 'append_text_chunk', 'commit_text_insert', 'get_comments', 'reply_to_comments', 'delete_comments', 'code_interpreter', 'delete_element', 'replace_cell', 'apply_style', 'get_style', 'add_comment', 'replace_text', 'ensure_bookmark', 'add_cross_ref', 'insert_page_break', 'set_page_layout', 'create_slide', 'insert_toc', 'python_interpreter', 'analyze_image', 'run_cli', 'pdf_to_image', 'get_document_discussion'
];

export const SHEET_TOOLS = ['get_values_by_range', 'set_values_by_range', 'code_interpreter', 'create_pivot_table', 'create_pivot_chart', 'get_pivot_tables', 'create_slicer', 'get_page_content', 'create_slide', 'run_cli', 'analyze_image', 'pdf_to_image', 'get_document_discussion']

export const SLIDE_TOOLS = ['get_slides_overview', 'get_slide_detail', 'get_selection', 'get_page_content', 'create_slide', 'edit_slide', 'run_cli', 'analyze_image', 'pdf_to_image', 'get_document_discussion'];

export const EMAIL_TOOLS = ["read_email_content", "write_email", "send_email", "read_attachments", "get_recent_email_history", "create_todo_task", "get_todo_tasks", "update_todo_task", "delete_todo_task", "get_calendar_events", "create_calendar_event", "update_calendar_event", "delete_calendar_event", "create_mail_folder", "move_email", "get_mail_folders", "search_email", "search", 'analyze_image', 'pdf_to_image'];

/** Document types with a tool catalog. 'common' holds cross-type tools. */
export const TOOL_TYPES = ['doc', 'sheet', 'slide', 'email', 'common'] as const;
export type ToolType = (typeof TOOL_TYPES)[number];

export const TOOL_CATALOG: Record<string, string[]> = {
  doc: DOC_TOOLS,
  sheet: SHEET_TOOLS,
  slide: SLIDE_TOOLS,
  email: EMAIL_TOOLS,
  common: [],
};

/** Optional display metadata; falls back to the raw tool name. */
export const TOOL_LABELS: Record<string, string> = {
  read_document: '读取文档',
  insert_text: '插入文本',
  get_ooxml_map: '获取 OOXML 映射',
  get_document_map: '获取文档结构',
  append_text_chunk: '追加文本块',
  commit_text_insert: '提交文本插入',
  replace_text: '替换文本',
  execute_commands: '执行命令',
  apply_style: '应用样式',
  insert_element: '插入元素',
  delete_element: '删除元素',
  replace_cell: '替换单元格',
  add_comment: '添加批注',
  get_style: '获取样式',
  ensure_bookmark: '创建书签',
  add_cross_ref: '添加交叉引用',
  insert_page_break: '插入分页符',
  set_page_layout: '页面布局设置',
  edit_ooxml: '编辑 OOXML',
  query_ooxml: '查询 OOXML',
  insert_toc: '插入目录',
  get_comments: '获取批注',
  reply_to_comments: '回复批注',
  delete_comments: '删除批注',
  create_images: '生成图片',
  search: '搜索',
  get_page_content: '获取页面内容',
  save_as_skill: '保存为技能',
  update_user_profile: '更新用户画像',
  create_slide: '创建幻灯片',
  run_cli: '执行 CLI',
  pdf_to_image: 'PDF 转图片',
  wiki: '知识库',
  analyze_image: '分析图片',
  code_interpreter: '代码解释器',
  python_interpreter: 'Python 解释器',
  pip_install: '安装依赖',
  create_pivot_table: '创建数据透视表',
  create_pivot_chart: '创建数据透视图',
  get_pivot_tables: '获取数据透视表',
  create_slicer: '创建切片器',
  get_slides_overview: '获取幻灯片概览',
  get_slide_detail: '获取幻灯片详情',
  get_selection: '获取选中内容',
  edit_slide: '编辑幻灯片',
  get_values_by_range: '获取值',
  set_values_by_range: '设置值',
  read_email_content: '读取邮件内容',
  write_email: '撰写邮件',
  send_email: '发送邮件',
  read_attachments: '读取附件',
  get_recent_email_history: '获取最近邮件历史',
  create_todo_task: '创建待办任务',
  get_todo_tasks: '获取待办任务',
  update_todo_task: '更新待办任务',
  delete_todo_task: '删除待办任务',
  get_calendar_events: '获取日历事件',
  create_calendar_event: '创建日历事件',
  update_calendar_event: '更新日历事件',
  delete_calendar_event: '删除日历事件',
  create_mail_folder: '创建邮件文件夹',
  move_email: '移动邮件',
  get_mail_folders: '获取邮件文件夹',
  search_email: '搜索邮件',
  get_document_discussion: '获取文档协作讨论',
};