import { DataTypes, Model } from 'sequelize';
import sequelize from './db'; // Your Sequelize connection configuration

export class UserAgentModel extends Model {
    public id!: number;
    public userId: string;
    public agentId: number;
    public role: 'owner' | 'user';
    public createdAt?: Date;
    public updatedAt?: Date;
}

const UserAgent = sequelize.define<UserAgentModel>('user_agents',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        // users.id is a UUID (see models/users.ts); keep it consistent here.
        userId: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        agentId: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },
        role: {
            type: DataTypes.ENUM('owner', 'user'),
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
        modelName: "user_agents",
        underscored: true,
        indexes: [
            {
                unique: true,
                fields: ['user_id', 'agent_id'],
            },
            {
                fields: ['agent_id'],
            },
        ],
    }
);

export default UserAgent;
