import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

/**
 * Admin-managed tool registry, grouped by document type (doc / sheet / slide /
 * email / common). The tool NAME catalog itself comes from
 * constants/tool-catalog.ts; this table persists per-tool state such as
 * whether the tool is enabled. Rows are seeded from the catalog on the first
 * admin catalog sync (see routes/admin-tools.ts).
 */
export class ToolConfigModel extends Model {
    public id!: number;
    public name!: string;
    public type!: string;
    public displayName?: string;
    public description?: string;
    public enabled!: boolean;
    public sortOrder!: number;
    public createdAt?: Date;
    public updatedAt?: Date;
}

const ToolConfig = sequelize.define<ToolConfigModel>('tool_config',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        name: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        type: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        displayName: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        description: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        enabled: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true,
        },
        sortOrder: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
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
        modelName: "tool_configs",
        underscored: true,
        indexes: [
            {
                unique: true,
                fields: ['type', 'name'],
            },
        ],
    }
);

export default ToolConfig;