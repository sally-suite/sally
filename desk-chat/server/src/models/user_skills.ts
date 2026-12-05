import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

export class UserSkillModel extends Model {
    public id!: number;
    public name!: string;
    public type?: string;
    public displayName?: string;
    public description?: string;
    public instruction?: string;
    public email!: string;
    public createdAt?: Date;
    public updatedAt?: Date;
}

const UserSkill = sequelize.define<UserSkillModel>('user_skill',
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
            allowNull: true,
        },
        displayName: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        description: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        instruction: {
            type: DataTypes.TEXT,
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
        modelName: "user_skills",
        underscored: true,
    }
);

export default UserSkill;
