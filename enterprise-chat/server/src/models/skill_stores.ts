import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

/**
 * Skill Store / Marketplace listing — mirrors agent_store.ts.
 *
 * Review lifecycle: pending -> approved/rejected, deprecated for unpublish.
 * One skill maps to at most one listing (skillId is unique). The skill content
 * itself lives in `user_skills`; installers reference the same row through
 * `skill_installs`, so updates by the owner propagate to everyone.
 */
export class SkillStoreModel extends Model {
    public id!: number;
    public skillId!: number;
    public publisherEmail!: string | null;
    public status!: 'pending' | 'approved' | 'rejected' | 'deprecated';
    public isOfficial!: boolean;
    // Admin-controlled flag: when true (and status=approved), the skill shows
    // up directly in every user's skill list without requiring an install.
    public directShow!: boolean;
    public categories!: string[];
    public version!: string | null;
    public reviewComment!: string | null;
    public reviewedBy!: string | null;
    public reviewedAt!: Date | null;
    public installCount!: number;
    public createdAt?: Date;
    public updatedAt?: Date;
}

const SkillStore = sequelize.define<SkillStoreModel>('skillStore', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    skillId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        unique: true,
    },
    publisherEmail: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    status: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'pending',
        validate: {
            isIn: [['pending', 'approved', 'rejected', 'deprecated']]
        }
    },
    isOfficial: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
    },
    directShow: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
    },
    categories: {
        type: DataTypes.TEXT,
        get() {
            const raw = this.getDataValue('categories');
            return raw ? JSON.parse(raw) : [];
        },
        set(val: string[]) {
            this.setDataValue('categories', JSON.stringify(val || []));
        }
    },
    version: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    reviewComment: {
        type: DataTypes.TEXT,
        allowNull: true,
    },
    reviewedBy: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    reviewedAt: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    installCount: {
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
}, {
    modelName: "skill_stores",
    underscored: true,
});

export default SkillStore;
