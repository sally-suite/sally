import { DataTypes, Model } from 'sequelize';
import sequelize from './db'; // 你的 Sequelize 连接配置

export class AgenMdel extends Model {
    public id!: number;
    public type: string;
    public action: string;
    public avatar: string;
    public name: string;
    public introduce: string;
    public description!: string;
    public instruction!: string;
    public tools: string[];
    public agents: string[];
    public visibility: 'private' | 'public';
    public status: 'active' | 'inactive';
    public isBuiltin: boolean;
    public version!: string;
    public dataAsContext: string;
    public tags: string[];
    public acitions: string[];
    public owner!: string;
    public createdAt?: Date;
    public updatedAt?: Date;
}

const Agent = sequelize.define<AgenMdel>('agents',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        type: {
            type: DataTypes.STRING,
        },
        action: {
            type: DataTypes.STRING,
        },
        avatar: {
            type: DataTypes.TEXT, // base64 编码的图片可能很长，STRING(VARCHAR(255)) 会溢出
        },
        name: {
            type: DataTypes.STRING,
        },
        description: {
            type: DataTypes.STRING,
        },
        introduce: {
            type: DataTypes.STRING,
        },
        instruction: {
            type: DataTypes.TEXT,
        },
        tools: {
            type: DataTypes.TEXT,
            get() {
                const raw = this.getDataValue('tools')
                return raw ? JSON.parse(raw) : []
            },
            set(val) {
                this.setDataValue('tools', JSON.stringify(val))
            }
        },
        agents: {
            type: DataTypes.TEXT,
            get() {
                const raw = this.getDataValue('agents')
                return raw ? JSON.parse(raw) : []
            },
            set(val) {
                this.setDataValue('agents', JSON.stringify(val))
            }
        },
        tags: {
            type: DataTypes.TEXT,
            get() {
                const raw = this.getDataValue('tags')
                return raw ? JSON.parse(raw) : []
            },
            set(val) {
                this.setDataValue('tags', JSON.stringify(val))
            }
        },
        visibility: {
            type: DataTypes.STRING,
            allowNull: false,
            validate: {
                isIn: [['private', 'public']]
            }
        },
        status: {
            type: DataTypes.STRING,
            allowNull: false,
            validate: {
                isIn: [['active', 'inactive']]
            }
        },
        isBuiltin: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
        },
        version: {
            type: DataTypes.STRING
        },
        dataAsContext: {
            type: DataTypes.BOOLEAN
        },
        acitions: {
            type: DataTypes.TEXT,
            get() {
                const raw = this.getDataValue('acitions')
                return raw ? JSON.parse(raw) : []
            },
            set(val) {
                this.setDataValue('acitions', JSON.stringify(val))
            }
        },
        owner: {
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
        modelName: "agents",
        underscored: true,
    }
);

export default Agent;
