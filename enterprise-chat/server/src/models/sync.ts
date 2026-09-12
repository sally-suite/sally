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
import './user_skills'
import './user_memories'
import './skill_stores'
import './skill_installs'
import './model_configs'
import './sessions'
import './session_messages'
import './session_memory'
import './session_trees'
import './session_llm_calls'
import './usage_logs'
import './mcp_servers'
import './format_presets'
import './tool_configs'
import './audit_logs'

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
}