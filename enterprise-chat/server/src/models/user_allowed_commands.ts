import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

/**
 * 用户持久命令白名单（审批卡「始终允许此前缀」）：每行一条
 * (email, prefix) 二元前缀规则。多用户各自独立、不再共写一个
 * permissions.json；写入前已经过 rememberablePrefixes 的
 * 包装器/内联代码豁免与全段覆盖守卫（见 services/agent-loop/permissions.ts）。
 */
export class UserAllowedCommandModel extends Model {
    public id!: number;
    public email!: string;
    public prefix!: string;
    public createdAt?: Date;
    public updatedAt?: Date;
}

const UserAllowedCommands = sequelize.define<UserAllowedCommandModel>('user_allowed_commands',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        email: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        prefix: {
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
        },
    },
    {
        modelName: 'user_allowed_commands',
        underscored: true,
    }
);

export default UserAllowedCommands;
