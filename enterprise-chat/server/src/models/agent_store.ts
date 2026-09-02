import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

/**
 * Agent Store / Marketplace listing.
 *
 * This table represents the "上架清单" for the Agent marketplace: a review
 * lifecycle (pending -> approved/rejected, plus deprecated for unpublish).
 * One agent maps to at most one listing (agentId is unique).
 *
 * NOTE: the earlier retail-style fields (price/stock) were intentionally
 * dropped. For enterprise governance the store is about approval + availability,
 * not inventory/pricing.
 */
export class AgentStoreModel extends Model {
    public id!: number;
    public agentId!: number;
    public publisherId!: number | null;
    public publisherEmail!: string | null;
    public status!: 'pending' | 'approved' | 'rejected' | 'deprecated';
    public isOfficial!: boolean;
    public categories!: string[];
    public version!: string | null;
    public reviewComment!: string | null;
    public reviewedBy!: string | null;
    public reviewedAt!: Date | null;
    public installCount!: number;
    public createdAt?: Date;
    public updatedAt?: Date;
}

const AgentStore = sequelize.define<AgentStoreModel>('agentStore', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    agentId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        unique: true,
    },
    publisherId: {
        type: DataTypes.INTEGER,
        allowNull: true,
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
    modelName: "agent_stores",
    underscored: true,
});

export default AgentStore;
