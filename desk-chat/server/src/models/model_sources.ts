import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

/**
 * Connected model sources. Built-in sources ('local' desk server, 'sally'
 * online activation) live outside this table; each row is one connected
 * enterprise server ("ent:<uuid>").
 */
export class ModelSourcesModel extends Model {
    public id!: string;
    public kind!: string;
    public label?: string;
    public baseUrl!: string;
    public credential!: string;
    public email?: string;
    public status?: string;
    public createdAt?: Date;
    public updatedAt?: Date;
}

const ModelSources = sequelize.define<ModelSourcesModel>('model_sources',
    {
        id: {
            type: DataTypes.STRING,
            primaryKey: true,
        },
        kind: {
            type: DataTypes.STRING,
            defaultValue: 'enterprise',
        },
        label: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        baseUrl: {
            type: DataTypes.STRING,
        },
        credential: {
            type: DataTypes.STRING,
        },
        email: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        status: {
            type: DataTypes.STRING,
            defaultValue: 'active',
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
        modelName: 'model_sources',
        underscored: true,
    }
);

export default ModelSources;
