import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

export interface McpUserCredentialModel extends Model {
    id: string;
    userEmail: string;
    serverId: string;
    authHeaders: Record<string, string>;
    createdAt?: Date;
    updatedAt?: Date;
}

const McpUserCredentials = sequelize.define<McpUserCredentialModel>('McpUserCredentials', {
    id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
    },
    userEmail: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    serverId: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    authHeaders: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: {},
    },
}, {
    tableName: 'mcp_user_credentials',
    timestamps: true,
    underscored: true,
    indexes: [
        {
            unique: true,
            fields: ['user_email', 'server_id'],
        },
    ],
});

export default McpUserCredentials;