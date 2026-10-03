import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

export class ErrorLogModel extends Model {
    public id!: number;
    public requestId!: string;
    public email!: string;
    public method!: string;
    public path!: string;
    public statusCode!: number;
    public errorMessage?: string;
    public errorStack?: string;
    public requestBody?: string;
    public ip?: string;
    public userAgent?: string;
    public createdAt?: Date;
}

/**
 * 服务端异常日志（append-only，仅记录 /api/* 中 5xx 失败请求）。
 * 由 app.ts 的 setErrorHandler + onResponse Hook 写入，用于在管理后台
 * 排查线上 500 等服务端错误（如切换模型后 chat_proxy 失败）。
 */
const ErrorLog = sequelize.define<ErrorLogModel>('error_log',
    {
        id: {
            type: DataTypes.BIGINT,
            primaryKey: true,
            autoIncrement: true,
        },
        // Fastify request id（genReqId 生成 UUID），返回给客户端，便于用户报障时精确检索
        requestId: {
            type: DataTypes.STRING,
            defaultValue: '',
        },
        email: {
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
        statusCode: {
            type: DataTypes.INTEGER,
            defaultValue: 500,
        },
        // 错误 message（截断）
        errorMessage: {
            type: DataTypes.TEXT,
            defaultValue: null,
        },
        // 错误 stack（截断）
        errorStack: {
            type: DataTypes.TEXT,
            defaultValue: null,
        },
        // 脱敏后的请求参数 JSON 字符串（复用 audit-log 的 sanitizeBody）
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
        createdAt: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
        },
    },
    {
        modelName: 'error_logs',
        underscored: true,
        updatedAt: false, // append-only：不需要 updatedAt
    }
);

export default ErrorLog;