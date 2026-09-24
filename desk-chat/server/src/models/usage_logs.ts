import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

export class UsageLogModel extends Model {
  public id!: number;
  public email!: string;
  public provider!: string;
  public model!: string;
  public agent?: string;
  public promptTokens!: number;
  public completionTokens!: number;
  public totalTokens!: number;
  public latencyMs?: number;
  public stream!: boolean;
  public status?: string;
  public createdAt?: Date;
  public updatedAt?: Date;
}

/**
 * 每次模型调用一条 usage 记录（流式 / 非流式都记录），
 * 由 /api/chat_proxy 路由写入，用于 token 用量统计。
 * 与企业版 usage_logs 表结构保持一致。
 */
const UsageLog = sequelize.define<UsageLogModel>('usage_logs',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        email: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: '',
        },
        provider: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: '',
        },
        model: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        agent: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        promptTokens: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
        },
        completionTokens: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
        },
        totalTokens: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
        },
        latencyMs: {
            type: DataTypes.INTEGER,
            allowNull: true,
        },
        stream: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
        },
        status: {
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
        modelName: 'usage_logs',
        underscored: true,
    }
);

export default UsageLog;
