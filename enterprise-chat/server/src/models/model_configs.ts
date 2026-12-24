import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

/**
 * Global (admin-managed) default model configuration.
 *
 * These are site-wide defaults for each model, not tied to any user. The chat
 * client may override them per-user (via localStorage), but the values here
 * serve as the baseline when a user has not customized their own settings.
 *
 * `locked`: when true, the admin values forcibly override any client-sent
 * parameters in /api/chat_proxy (user-side preferences are ignored).
 */
export class ModelConfigModel extends Model {
    public id!: number;
    public provider!: string;
    public model!: string;
    public temperature!: number;
    public max_tokens!: number;
    public enable_thinking!: boolean;
    public reasoning_effort!: string;
    public locked!: boolean;
    /** 私有部署兼容模式：不下发厂商专有参数，并清洗消息中的非标准字段 */
    public self_hosted_compat!: boolean;
    public createdAt?: Date;
    public updatedAt?: Date;
}

const ModelConfig = sequelize.define<ModelConfigModel>('model_config',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        provider: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        model: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        temperature: {
            type: DataTypes.FLOAT,
            allowNull: false,
            defaultValue: 0.7,
        },
        max_tokens: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 65536,
        },
        enable_thinking: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
        },
        reasoning_effort: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'medium',
        },
        locked: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
        },
        self_hosted_compat: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
        },
        createdAt: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
        },
        updatedAt: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
        }
    },
    {
        modelName: "model_configs",
        underscored: true,
        indexes: [
            {
                unique: true,
                fields: ['provider', 'model'],
            },
        ],
    }
);

export default ModelConfig;
