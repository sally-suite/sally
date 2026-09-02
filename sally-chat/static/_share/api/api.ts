/**
 * 接口url
 * login ---- 业务调用的具体的请求方法名
 * GET ---- 传递给axios的method
 * /auth/login  ----- 接口url
 * method和url中间强制空格一个，在http中会统一解析
 *
 * 支持在url中定义动态参数，然后在业务中根据实际场景给请求方法传递参数，赋值给动态参数
 * eg  /auth/:userId/login
 *     userId为动态参数
 *     参数赋值： login({userId: 1})
 */
const api = {
  login: 'POST /auth/login', //token
  getMessages: 'GET /message/get_messages',
  sentMessage: 'POST /message/sent_message',
  chat: 'POST /chat_proxy',
  chatStreamLine: 'STREAMLINE /chat_proxy',
  embeddings: 'POST /embeddings',
  completions: 'POST /completions',
  speechToText: 'POST /speech_to_text',
  setUserProperty: 'POST /user/set_property',
  getUserProperty: 'POST /user/get_property',
  checkUser: 'POST /user/check_state',
  getAgent: 'POST /agent/get_agent',
  getAgents: 'POST /agent/get_agents',
  addAgent: 'POST /agent/add_agent',
  updateAgent: 'POST /agent/update_agent',
  removeAgent: 'POST /agent/remove_agent',
  getPoints: "POST /user/get_points",
  search: 'POST /search/web_pages',
  getPageContent: 'POST /search/page_content',
  searchImages: 'POST /search/images',
  generateImages: 'POST /images/generations',
  getModels: 'POST /models/get_models',
  addModel: 'POST /models/add_model',
  removeModel: 'POST /models/remove_model',

  getProviderModels: 'POST /models/get_provider_models',
  getProviders: 'POST /models/get_providers',
  addProvider: 'POST /models/add_provider',
  removeProvider: 'POST /models/remove_provider',

  // getAdminModels: 'POST /models/get_admin_models',
  // addAdminModel: 'POST /models/add_model',
  // removeAdminModel: 'POST /models/remove_model',

  // admin
  getAdminModels: 'POST /admin/models/get_models',
  addAdminModel: 'POST /admin/models/add_model',
  removeAdminModel: 'POST /admin/models/remove_model',


  addPlan: 'POST /plans/add_plan',
  getPlan: 'POST /plans/get_plan',
  getPlanList: 'POST /plans/get_plans',
  removePlan: 'POST /plans/remove_plan',
  imageProxy: 'PROXY /images/proxy',
  addBookmark: 'POST /bookmark/add_bookmark',
  getBookmarkList: 'POST /bookmark/get_bookmarks',
  removeBookmark: 'POST /bookmark/remove_bookmark',
  addProject: 'POST /project/add_project',
  getProjects: 'POST /project/get_projects',
  removeProject: 'POST /project/remove_project',
  updateProject: 'POST /project/update_project',
  searchPapers: 'POST /search/scholar/search_papers',
  searchScholar: 'POST /search/scholar/search_scholar',
  getCitation: 'POST /search/scholar/get_citation',
  getUserPrompts: 'POST /prompts/get_prompts',
  addUserPrompt: 'POST /prompts/add_prompt',
  removeUserPrompt: 'POST /prompts/remove_prompt',
  getMonthlyQuota: 'POST /user/get_monthly_quota',
  getInviteCode: 'GET /user/invite_code',
  addSkill: 'POST /user/add_skill',
  getSkills: 'POST /user/get_skills',
  removeSkill: 'POST /user/remove_skill',

  sendSms: 'POST /auth/sms/send',
  verifySms: 'POST /auth/sms/verify',

  fileRead: 'POST /file/read',
  fileWrite: 'POST /file/write',
  fileList: 'POST /file/list',
  fileDelete: 'POST /file/delete',
  fileStat: 'POST /file/stat',
  fileExists: 'POST /file/exists',
  fileMkdir: 'POST /file/mkdir',
  fileRmdir: 'POST /file/rmdir',
  fileDownloadUrl: 'POST /file/download_url',
  fileProjectPath: 'POST /file/project-path',
  fileOpen: 'POST /file/open',
  execute: 'POST /cli/execute',
  executeStream: 'STREAM /cli/stream',

  addMemory: 'POST /user/add_memory',
  getMemories: 'POST /user/get_memories',
  removeMemory: 'POST /user/remove_memory',

  sallyFileList: 'POST /sally-file/list',
  sallyFileRead: 'POST /sally-file/read',
  sallyFileWrite: 'POST /sally-file/write',
  sallyFileDelete: 'POST /sally-file/delete',
  sallyFileMkdir: 'POST /sally-file/mkdir',
  sallyFileExists: 'POST /sally-file/exists',

  // Session history APIs
  saveSession: 'POST /history/save_session',
  getSession: 'GET /history/get_session/:id',
  getSessions: 'POST /history/get_sessions',
  searchSessions: 'POST /history/search_sessions',
  deleteSession: 'POST /history/delete_session',
  clearSessions: 'POST /history/clear_sessions',
  getAllSessions: 'GET /history/get_all_sessions',

  // Enterprise split-table session APIs (used only by the enterprise build)
  syncSession: 'POST /history/sync_session',
  upsertMessages: 'POST /history/upsert_messages',
  deleteMessage: 'POST /history/delete_message',
  upsertMemory: 'POST /history/upsert_memory',
  saveTree: 'POST /history/save_tree',

  wikiInit: 'POST /wiki/init',
  wikiIngest: 'POST /wiki/ingest',
  wikiIngestAll: 'POST /wiki/ingest-all',
  wikiRemove: 'POST /wiki/remove',
  wikiRead: 'POST /wiki/read',
  wikiList: 'POST /wiki/list',
  wikiLint: 'POST /wiki/lint',
  wikiSynthesis: 'POST /wiki/synthesis',
  wikiExport: 'POST /wiki/export',
  wikiSearch: 'POST /wiki/search',
  wikiRelated: 'POST /wiki/related',
  wikiAddNote: 'POST /wiki/add-note',
  wikiProcessedFiles: 'POST /wiki/processed-files',
  wikiResolveLink: 'POST /wiki/resolve-link',

  skillhubSearch: 'POST /skillhub/search',
  skillhubInstall: 'STREAMLINE /skillhub/install',
};

export default api;
