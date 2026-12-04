import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

export class SessionLlmCallModel extends Model {
  public id!: number;
  public sessionId?: string;
  public email?: string;
  public source?: string;
  public agent?: string;
  public model!: string;
  public provider?: string;
  public request?: string;
  public response?: string;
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
 * Per-call raw LLM log: the exact messages sent to the model and the full
 * response received. Append-only (never updated/deleted), one row per model
 * call. Grouped by the client-provided `sessionId` — for chat this is the
 * conversation id, for one-shot operations (expand, spellcheck, ...) the
 * frontend generates a fresh uuid per operation. Joined to `sessions` by
 * sessionId in the admin session pages.
 */
const SessionLlmCall = sequelize.define<SessionLlmCallModel>('session_llm_calls',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        sessionId: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        email: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        source: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        agent: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        model: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        provider: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        request: {
            type: DataTypes.TEXT,
            allowNull: true,
            get() {
                const raw = this.getDataValue('request');
                if (!raw) return null;
                try {
                    return typeof raw === 'string' ? JSON.parse(raw) : raw;
                } catch {
                    return raw;
                }
            },
            set(value: any) {
                this.setDataValue('request', value == null ? null : JSON.stringify(value));
            },
        },
        response: {
            type: DataTypes.TEXT,
            allowNull: true,
            get() {
                const raw = this.getDataValue('response');
                if (!raw) return null;
                try {
                    return typeof raw === 'string' ? JSON.parse(raw) : raw;
                } catch {
                    return raw;
                }
            },
            set(value: any) {
                // Full assistant message: { role, content, tool_calls?, ... }
                this.setDataValue('response', value == null ? null : JSON.stringify(value));
            },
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
        modelName: 'session_llm_calls',
        underscored: true,
        indexes: [
            // { fields: ['sessionId'] },
            // { fields: ['email', 'createdAt'] },
            // { fields: ['source'] },
        ],
    }
);

export default SessionLlmCall;
