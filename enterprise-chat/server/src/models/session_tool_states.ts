import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

/**
 * Per-session dynamic tool state for the agent-loop's lazy tool loading
 * (dynamicTools / dynamicToolMeta / dynamicSkills). One row per session,
 * the whole DynamicState object serialized into `data`.
 *
 * 注意：与 tool_configs 同理，不要定义唯一索引（SQLite sync alter 重建表
 * 时会把它当作约束导致失败）。去重由应用层的 upsert 逻辑保证。
 */
export class SessionToolStateModel extends Model {
    public id!: number;
    public sessionId!: string;
    public data?: string;
    public createdAt?: Date;
    public updatedAt?: Date;
}

const SessionToolState = sequelize.define<SessionToolStateModel>('session_tool_state',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        sessionId: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        data: {
            type: DataTypes.TEXT,
            allowNull: true,
            get() {
                const raw = this.getDataValue('data');
                if (!raw) return null;
                try {
                    return typeof raw === 'string' ? JSON.parse(raw) : raw;
                } catch {
                    return null;
                }
            },
            set(value: unknown) {
                this.setDataValue('data', value == null ? null : JSON.stringify(value));
            },
        },
        createdAt: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
        },
        updatedAt: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
        },
    },
    {
        modelName: 'session_tool_states',
        underscored: true,
        indexes: [
            { fields: ['session_id'] },
        ],
    }
);

export default SessionToolState;
