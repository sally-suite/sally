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
    /** Sub-agent delegation: parent session id for delegated child sessions (NULL = top-level). */
    public parentSessionId?: string | null;
    public pinned?: boolean;
    public tree?: string;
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
        parentSessionId: {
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
    }
);

export default Session;