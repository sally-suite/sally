/**
 * chat-core 的平台差异配置与共享类型。
 *
 * 所有平台差异显式化为配置，由 chatContext.tsx（desk/office/wps/side）与
 * chatContext.enter.tsx（enterprise）两个装配文件注入；核心编排层不 import
 * 任何 *.desk.* / *.enter.* / *.wps.* 变体文件，也不感知后端拓扑。
 */
import type { DocType, IChatPlugin, Platform } from 'chat-list/types/plugin';
import type { IChatMessage } from 'chat-list/types/message';

/**
 * 会话所属项目的可序列化引用（结构上与 service/backend-scope 的 ProjectSourceRef 兼容；
 * 核心层不 import service/backend-scope，避免状态/编排层与请求路由耦合）。
 */
export interface SessionProjectRef {
  projectId?: number;
  backend?: 'local' | 'remote' | 'desktop';
  /** 企业源 id；本地项目为空 */
  sourceId?: string;
  /** 企业端连接电脑端（relay）项目时的设备 id */
  deviceId?: string;
  /** 电脑端设备名称（仅用于展示/日志，路由只用 deviceId） */
  deviceName?: string;
}

export interface ChatCoreConfig {
  /** 平台标识（由装配文件通过 platform() 计算后注入） */
  platform: Platform;
  docType: DocType;
  /** Provider 挂载时 agent-store 的初始 plugins（desk: insidePlugins；enter: []） */
  initialPlugins: (insidePlugins: IChatPlugin[]) => IChatPlugin[];
  /**
   * 隐私检查：desk/office 检查 SHOW_PRIVATE_STATE 并插入隐私卡；enter 不提供（视为通过）。
   * ctx 由核心层提供，用于隐私卡确认后的 newChat 与插入提示消息。
   */
  checkPrivacy?: (ctx: {
    newChat: () => void;
    appendMsg: (msg: IChatMessage) => void;
  }) => Promise<boolean>;
  /** MCP proxy base url（desk: getMcpProxyBaseUrl()；enter: SHEET_CHAT_SITE） */
  mcpProxyBaseUrl: () => string | undefined;
  /** 认证后是否由 Provider 触发 loadProjects（desk 由 useProject 自行加载） */
  loadProjectsOnAuth: boolean;
  /** terminate 时取消会话 run；缺省 cancelAgentLoopRun(sessionId)（内部按会话项目引用路由，见 §5.5） */
  onTerminateRun?: (sessionId: string) => void;
  /**
   * 解析 built-in agent 列表（enter 走 admin overrides；缺省直接使用 insidePlugins）。
   * 自定义 agent 的合并由核心层统一完成。
   */
  resolveBasePlugins?: (insidePlugins: IChatPlugin[], docType: DocType) => Promise<IChatPlugin[]>;
  /** loadAgents 完成后自动选中第一个 agent 并释放 loading（enter） */
  selectFirstAgentOnLoad?: boolean;
  /** 快捷回复 abort 行为：'stop'（desk）| 'mute'（enter） */
  quickReplyAbort: 'stop' | 'mute';
  /** 保存会话是否写入 images（desk 写；enter 不写 base64） */
  persistImages: boolean;
  /** chat 请求附加 source 字段（enter: 'chat'；desk 不设置） */
  chatSource?: string;
}
