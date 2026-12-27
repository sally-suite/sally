import sequelize from './db'
import './agents'
import './access_key'
import './agent_store'
import './bookmarks'
import './config'
// import './conversations'
// import './messages'
import './user_agents'
import './users'
import './user_models'
import './user_providers'
// import './user_plans'
import './user_prompts'
import './projects'
import './project_members'
import './project_content_sources'
import './project_access_requests'
import './document_thread_messages'
import './document_share_links'
import './document_share_guests'
import './user_notifications'
import './notification_deliveries'
import './user_skills'
import './user_memories'
import './user_allowed_commands'
import './skill_stores'
import './skill_installs'
import './model_configs'
import './image_model_configs'
import './sessions'
import './session_messages'
import './session_memory'
import './session_trees'
import './session_llm_calls'
import './agent_sub_runs'
import './usage_logs'
import './mcp_servers'
import './mcp_user_credentials'
import './format_presets'
import './tool_configs'
import './audit_logs'
import './error_logs'
import './session_tool_states'
import './relay_devices'

// sequelize.sync({ alter: true }) // 使用 `alter: true` 来修改表结构而不是重新创建
//     .then(() => {
//         console.log('数据库同步成功！');
//     })
//     .catch((error) => {
//         console.error('数据库同步失败：', error);
//     });

export const sync = async (force: boolean = false) => {
    // SQLite alter 过程可能残留 _backup 表（上次 sync 被中断导致），先清理
    if (!force) {
        const tables = await sequelize.getQueryInterface().showAllTables();
        const backupTables = tables.filter((t: string) => t.endsWith('_backup'));
        for (const table of backupTables) {
            console.log(`🧹 Cleaning up stale backup table: ${table}`);
            await sequelize.getQueryInterface().dropTable(table);
        }
    }
    await sequelize.sync({ alter: true, force }) // 使用 `alter: true` 来修改表结构而不是重新创建

    // Sequelize 的 sync(alter) 不会为已存在的表补建缺失的索引，这里显式保证。
    // 用 IF NOT EXISTS 幂等执行，启动开销可忽略。
    const ensureIndexes = [
        // 会话列表/清理按 email 过滤（routes/history.ts get_sessions / clear_sessions）
        `CREATE INDEX IF NOT EXISTS sessions_email_created ON sessions (email, created_at)`,
        `CREATE INDEX IF NOT EXISTS sessions_email_updated ON sessions (email, updated_at)`,
        // LLM 调用记录：按会话、按用户时间范围统计（service/llm-call.ts、usage 统计）
        `CREATE INDEX IF NOT EXISTS session_llm_calls_session_id ON session_llm_calls (session_id)`,
        `CREATE INDEX IF NOT EXISTS session_llm_calls_email_created ON session_llm_calls (email, created_at)`,
        // token 用量统计
        `CREATE INDEX IF NOT EXISTS usage_logs_email_created ON usage_logs (email, created_at)`,
        `CREATE INDEX IF NOT EXISTS usage_logs_created_at ON usage_logs (created_at)`,
        // 异常日志：按用户、时间范围检索（管理后台错误日志页）
        `CREATE INDEX IF NOT EXISTS error_logs_email_created ON error_logs (email, created_at)`,
        `CREATE INDEX IF NOT EXISTS error_logs_created_at ON error_logs (created_at)`,
        // 生图模型配置：同一 provider+model 只允许一条（admin-image-models findOrCreate 去重键）
        `CREATE UNIQUE INDEX IF NOT EXISTS image_model_configs_provider_model ON image_model_configs (provider, model)`,
        // 命令白名单：按用户查前缀（agent-loop isRunApproved），(email, prefix) 唯一去重
        `CREATE UNIQUE INDEX IF NOT EXISTS user_allowed_commands_email_prefix ON user_allowed_commands (email, prefix)`,
        // Per-project optional integrations (wiki, zotero, …); default project scopes by scope_email
        `CREATE UNIQUE INDEX IF NOT EXISTS project_content_sources_project_scope_type ON project_content_sources (project_id, scope_email, type_id)`,
        // 主子会话树：子会话按父会话拉取（history get_sessions?parentSessionId=）
        `CREATE INDEX IF NOT EXISTS sessions_parent_session ON sessions (parent_session_id)`,
        // delegate 子 run 索引：按父会话列子 run、状态徽标
        `CREATE INDEX IF NOT EXISTS agent_sub_runs_parent_session ON agent_sub_runs (parent_session_id, created_at)`,
    ];
    for (const sql of ensureIndexes) {
        try {
            await sequelize.query(sql);
        } catch (err: any) {
            console.warn(`⚠️ ensureIndex failed: ${sql}\n  ${err.message}`);
        }
    }
}