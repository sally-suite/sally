import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

export type ImageCapability = 'generate' | 'edit';

export class ImageModelConfigsModel extends Model {
    public id!: number;
    public provider?: string;
    public model!: string;
    public adapter?: string;
    public capabilities?: ImageCapability[];
    public baseUrl?: string;
    public apiKey?: string;
    public isDefaultGenerate?: boolean;
    public isDefaultEdit?: boolean;
    public createdAt?: Date;
    public updatedAt?: Date;
}

function parseCapabilities(raw: unknown): ImageCapability[] {
    if (Array.isArray(raw)) return raw as ImageCapability[];
    if (typeof raw === 'string') {
        try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : ['generate'];
        } catch {
            return ['generate'];
        }
    }
    return ['generate'];
}

const ImageModelConfigs = sequelize.define<ImageModelConfigsModel>(
    'image_model_configs',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        provider: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        model: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        adapter: {
            type: DataTypes.STRING,
            allowNull: true,
            defaultValue: 'openai-generations',
        },
        capabilities: {
            type: DataTypes.TEXT,
            allowNull: true,
            get() {
                return parseCapabilities(this.getDataValue('capabilities'));
            },
            set(value: ImageCapability[] | string) {
                const arr = Array.isArray(value) ? value : parseCapabilities(value);
                this.setDataValue('capabilities', JSON.stringify(arr));
            },
        },
        baseUrl: {
            type: DataTypes.STRING,
        },
        apiKey: {
            type: DataTypes.STRING,
        },
        isDefaultGenerate: {
            type: DataTypes.BOOLEAN,
            defaultValue: false,
        },
        isDefaultEdit: {
            type: DataTypes.BOOLEAN,
            defaultValue: false,
        },
    },
    {
        modelName: 'image_model_configs',
        underscored: true,
    },
);

export default ImageModelConfigs;
