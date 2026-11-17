export type ConnectorAuthKind =
  | 'none'
  | 'static_token'
  | 'server_side'
  | 'oauth_code'
  | 'cli_delegate'
  | 'remote_mcp_oauth';

export type ConnectorRuntime = 'streamable_http' | 'stdio' | 'desk_client_only';

export interface CatalogConnectorMeta {
  id: string;
  name: string;
  name_en?: string;
  description?: string;
  description_zh?: string;
  description_en?: string;
  source: string;
  type?: string;
  auth_mode?: string;
  visible_in?: string[];
  examples_zh?: string[];
  examples_en?: string[];
}

export interface TokenSchemaField {
  key: string;
  label?: string;
  label_en?: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  description?: string;
}

export interface TokenSchema {
  title?: string;
  title_en?: string;
  description?: string;
  description_en?: string;
  docUrl?: string;
  docLabel?: string;
  fields?: TokenSchemaField[];
}

export interface ConnectorDetail extends CatalogConnectorMeta {
  marketplaceAvailable: boolean;
  runtime: ConnectorRuntime;
  authKind: ConnectorAuthKind;
  authRequired: boolean;
  authWebsite?: string;
  hasCli: boolean;
  tokenSchema?: TokenSchema;
  serverId: string;
  enabled: boolean;
  authStatus: ConnectorAuthStatus;
  /** False for CLI/stdio — only desktop client may enable. */
  serverEnableAllowed?: boolean;
}

export type ConnectorAuthStatus = 'disconnected' | 'pending' | 'connected' | 'expired';

export interface McpTemplate {
  type: 'stdio' | 'streamable-http';
  url?: string;
  command?: string;
  args?: string[];
  timeout?: number;
}