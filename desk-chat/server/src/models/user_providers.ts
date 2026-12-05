import { DataTypes, Model } from 'sequelize';
import sequelize from './db'; // Your Sequelize connection configuration

export class UserProvidersModel extends Model {
    public id!: string;
    public email?: string;
    public name: string;
    public baseUrl: string;
    public apiKey?: string;
    public createdAt?: Date;
    public updatedAt?: Date;
}

const UserProviders = sequelize.define<UserProvidersModel>('user_providers',
    {
        id: {
            type: DataTypes.STRING,
            primaryKey: true,
        },
        name: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        email: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        baseUrl: {
            type: DataTypes.STRING
        },
        apiKey: {
            type: DataTypes.STRING,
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
        modelName: "user_providers",
        underscored: true,
    }
);

export default UserProviders;
