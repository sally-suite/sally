import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

/**
 * Skill install/ownership relation — mirrors user_agents.ts.
 *
 * role='owner': the user who created the skill (one per skill).
 * role='user':  the user installed the skill from the Skill Hub.
 *
 * Installed skills reference the same `user_skills` row, so updates made by
 * the owner are visible to all installers.
 */
export class SkillInstallModel extends Model {
    public id!: number;
    public userId!: string;
    public skillId!: number;
    public role!: 'owner' | 'user';
    public createdAt?: Date;
    public updatedAt?: Date;
}

const SkillInstall = sequelize.define<SkillInstallModel>('skillInstall', {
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
    skillId: {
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
}, {
    modelName: "skill_installs",
    underscored: true,
    indexes: [
        {
            unique: true,
            fields: ['user_id', 'skill_id'],
        },
        {
            fields: ['skill_id'],
        },
    ],
});

export default SkillInstall;
