import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

export class UserMemoryModel extends Model {
    public id!: number;
    public name!: string;
    public title?: string;
    public content!: string;
    public tags?: string[];
    public email!: string;
    public createdAt?: Date;
    public updatedAt?: Date;
}

const UserMemory = sequelize.define<UserMemoryModel>('user_memory',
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
        title: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        content: {
            type: DataTypes.TEXT,
            allowNull: false,
        },
        tags: {
            type: DataTypes.JSONB,
            allowNull: true,
        },
        email: {
            type: DataTypes.STRING,
            allowNull: false,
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
        modelName: "user_memories",
        underscored: true,
        indexes: [
            {
                unique: true,
                fields: ['email', 'name'],
            },
        ],
    }
);

export default UserMemory;