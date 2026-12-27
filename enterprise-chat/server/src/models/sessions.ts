import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

export class SessionModel extends Model {
    public id!: string;
    public email!: string;
    public agent!: string;
    public model!: string;
    public input!: string;
    public messages?: string;
    public memory?: string;
    public images?: string;
    public tasks?: string;
    public projectId?: number;
    public userId?: string;
    public docType?: string;
    public docId?: string;
    public docName?: string;
    public pinned?: boolean;
    public tree?: string;
    public source?: string;
    /** Sub-agent delegation: the parent session this child session hangs under (null = top-level). */
    public parentSessionId?: string | null;
    public createdAt?: Date;
    public updatedAt?: Date;
}

const Session = sequelize.define<SessionModel>('sessions' as any,
    {
        id: {
            type: DataTypes.STRING,
            primaryKey: true,
        },
        email: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        agent: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        model: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        input: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        messages: {
            type: DataTypes.TEXT,
            allowNull: true,
            get() {
                const raw = this.getDataValue('messages');
                if (!raw) return [];
                try {
                    return typeof raw === 'string' ? JSON.parse(raw) : raw;
                } catch {
                    return [];
                }
            },
            set(value: any) {
                this.setDataValue('messages', JSON.stringify(value));
            },
        },
        memory: {
            type: DataTypes.TEXT,
            allowNull: true,
            get() {
                const raw = this.getDataValue('memory');
                if (!raw) return [];
                try {
                    return typeof raw === 'string' ? JSON.parse(raw) : raw;
                } catch {
                    return [];
                }
            },
            set(value: any) {
                this.setDataValue('memory', JSON.stringify(value));
            },
        },
        images: {
            type: DataTypes.TEXT,
            allowNull: true,
            get() {
                const raw = this.getDataValue('images');
                if (!raw) return null;
                try {
                    return typeof raw === 'string' ? JSON.parse(raw) : raw;
                } catch {
                    return null;
                }
            },
            set(value: any) {
                this.setDataValue('images', JSON.stringify(value));
            },
        },
        tasks: {
            type: DataTypes.TEXT,
            allowNull: true,
            get() {
                const raw = this.getDataValue('tasks');
                if (!raw) return [];
                try {
                    return typeof raw === 'string' ? JSON.parse(raw) : raw;
                } catch {
                    return [];
                }
            },
            set(value: any) {
                this.setDataValue('tasks', JSON.stringify(value));
            },
        },
        projectId: {
            type: DataTypes.INTEGER,
            allowNull: true,
        },
        userId: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        // Document type the session belongs to: 'doc' | 'sheet' | 'slide' | ...
        // Sessions are listed / searched per docType. NULL = legacy rows
        // created before this column existed.
        docType: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        docId: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        docName: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        pinned: {
            type: DataTypes.BOOLEAN,
            allowNull: true,
            defaultValue: false,
        },
        tree: {
            type: DataTypes.TEXT,
            allowNull: true,
            get() {
                const raw = this.getDataValue('tree');
                if (!raw) return null;
                try {
                    return typeof raw === 'string' ? JSON.parse(raw) : raw;
                } catch {
                    return null;
                }
            },
            set(value: any) {
                this.setDataValue('tree', JSON.stringify(value));
            },
        },
        // Where the session came from: 'chat' (chat UI, default) or an
        // operation id such as 'writing.expand' / 'review.spellCheck' for
        // non-chat one-shot operations. Used for source analytics and admin
        // session filtering.
        source: {
            type: DataTypes.STRING,
            allowNull: true,
            defaultValue: 'chat',
        },
        // Sub-agent delegation (docs/agent-loop-sub-agent-delegate-design.md §6.2): the
        // parent session id of a delegated child session. NULL for all
        // top-level sessions. The conversation list filters these out of the
        // top level and exposes them via ?parentSessionId=.
        parentSessionId: {
            type: DataTypes.STRING,
            allowNull: true,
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
        modelName: "sessions",
        underscored: true,
        indexes: [
            // 会话列表/清理按 email 过滤（history.ts get_sessions / clear_sessions）
            { name: "sessions_email_created", fields: ["email", "created_at"] },
            // 更新时间排序的分页查询
            { name: "sessions_email_updated", fields: ["email", "updated_at"] },
            // 主子会话树：按父会话拉取子会话（get_sessions?parentSessionId=）
            { name: "sessions_parent_session", fields: ["parent_session_id"] },
        ],
    }
);

export default Session;