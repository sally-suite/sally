import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

export class ProjectModel extends Model {
    public id!: number;
    public name!: string;
    public description?: string;
    public email!: string;
    public storage!: string; // e.g. 'local' | 'wps' | 'onedrive' | 'indexeddb' | 'google' etc.
    public path?: string; // storage root path or directory path
    public createdAt?: Date;
    public updatedAt?: Date;
}

const Project = sequelize.define<ProjectModel>('project',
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
        description: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        email: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        storage: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'local',
        },
        path: {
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
        }
    },
    {
        modelName: "projects",
        underscored: true,
    }
);

export default Project;
