import { DataTypes, Model } from "sequelize";
import sequelize from "./db";

export interface MCPServerModel extends Model {
    serverId: string;
    type: string;
    source: string;
    name: string;
    enabled: boolean;
    /** null = org-wide catalog; set = personal server owned by this user */
    ownerEmail: string | null;
    config: Record<string, any>;
    createdAt?: Date;
    updatedAt?: Date;
}

const MCPServers = sequelize.define<MCPServerModel>('MCPServers', {
    serverId: {
        type: DataTypes.STRING,
        primaryKey: true,
    },
    type: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'stdio',
    },
    source: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'config',
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    enabled: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
    },
    ownerEmail: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: null,
    },
    config: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: {},
    },
}, {
    tableName: 'mcp_servers',
    timestamps: true,
    underscored: true,
});

export default MCPServers;
