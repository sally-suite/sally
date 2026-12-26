import sequelize from './db'
import './agents'
import './access_key'
// import './agent_store'
import './bookmarks'
import './config'
// import './conversations'
// import './messages'
import './user_agents'
import './users'
import './user_models'
import './image_model_configs'
import './user_providers'
import './model_sources'
// import './user_plans'
import './user_prompts'
import './projects'
import './user_skills'
import './sessions'
import './agent_sub_runs'
import './zotero'
import './endnote'
import './usage_logs'
import './error_logs'
import './tool_configs'
import './session_tool_states'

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
        // tool_configs 历史上曾带唯一索引（type[,name]），SQLite sync(alter)
        // 重建表时会原样保留旧索引并因同 type 多行数据而失败。这里显式清掉。
        if ((tables as string[]).includes('tool_configs')) {
            const indexes = (await sequelize.getQueryInterface().showIndex('tool_configs')) as any[];
            for (const idx of indexes) {
                if (idx.unique && idx.primary === false && idx.name && idx.name !== 'tool_configs_id_pk') {
                    console.log(`🧹 Dropping legacy unique index on tool_configs: ${idx.name}`);
                    await sequelize.getQueryInterface().removeIndex('tool_configs', idx.name);
                }
            }
        }
    }
    await sequelize.sync({ alter: true, force }) // 使用 `alter: true` 来修改表结构而不是重新创建

    // user_image_models → image_model_configs 表名统一：老表数据一次性搬迁（新表已有数据则跳过）
    const tables = (await sequelize.getQueryInterface().showAllTables()) as string[];
    if (tables.includes('image_model_configs') && tables.includes('user_image_models')) {
        const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM image_model_configs');
        const count = Number((rows[0] as any)?.n ?? 0);
        if (count === 0) {
            await sequelize.query(
                'INSERT INTO image_model_configs ' +
                '(provider, model, adapter, capabilities, base_url, api_key, is_default_generate, is_default_edit, created_at, updated_at) ' +
                'SELECT provider, model, adapter, capabilities, base_url, api_key, is_default_generate, is_default_edit, created_at, updated_at ' +
                'FROM user_image_models'
            );
            console.log('📦 Migrated image model configs: user_image_models → image_model_configs');
        }
    }
}
