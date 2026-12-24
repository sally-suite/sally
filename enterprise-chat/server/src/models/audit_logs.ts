import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

export class AuditLogModel extends Model {
    public id!: number;
    public email!: string;
    public module!: string;
    public action!: string;
    public method!: string;
    public path!: string;
    public requestBody?: string;
    public ip?: string;
    public userAgent?: string;
    public status?: number;
    public success!: boolean;
    public durationMs?: number;
    public createdAt?: Date;
}

/**
 * 管理员操作审计日志（append-only，不提供修改/删除接口）。
 * 由 routes/admin.ts 的 onResponse Hook 自动写入（仅非 GET 请求）。
 */
const AuditLog = sequelize.define<AuditLogModel>('audit_log',
    {
        id: {
            type: DataTypes.BIGINT,
            primaryKey: true,
            autoIncrement: true,
        },
        email: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        module: {
            type: DataTypes.STRING,
            defaultValue: '',
        },
        action: {
            type: DataTypes.STRING,
            defaultValue: '',
        },
        method: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        path: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        // 脱敏后的请求参数 JSON 字符串（password/apiKey 等敏感字段会被替换为 ***）
        requestBody: {
            type: DataTypes.TEXT,
            defaultValue: null,
        },
        ip: {
            type: DataTypes.STRING,
            defaultValue: '',
        },
        userAgent: {
            type: DataTypes.STRING,
            defaultValue: '',
        },
        status: {
            type: DataTypes.INTEGER,
            defaultValue: null,
        },
        success: {
            type: DataTypes.BOOLEAN,
            defaultValue: true,
        },
        durationMs: {
            type: DataTypes.INTEGER,
            defaultValue: null,
        },
        createdAt: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
        },
    },
    {
        modelName: 'audit_logs',
        underscored: true,
        updatedAt: false, // append-only：不需要 updatedAt
    }
);

export default AuditLog;
