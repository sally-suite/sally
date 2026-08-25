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
 * Per-request LLM usage log. Written from the /api/chat_proxy route for every
 * chat completion (streaming and non-streaming), used for token/cost analytics.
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
