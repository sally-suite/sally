import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

/**
 * AI 智能排版（ai-format）内置样式模板。
 * config 字段以 JSON 文本存储 PresetConfig.elements 结构，
 * templateFile 为管理员上传的 Word(.docx) 模板文件访问地址。
 */
export class FormatPresetModel extends Model {
    public id!: number;
    public presetId!: string;
    public name!: string;
    public description!: string;
    public config!: string;
    public templateFile?: string;
    public enabled!: boolean;
    public sortOrder!: number;
    public createdAt?: Date;
    public updatedAt?: Date;
}

const FormatPreset = sequelize.define<FormatPresetModel>('format_preset',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        presetId: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true,
        },
        name: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        description: {
            type: DataTypes.STRING,
            defaultValue: '',
        },
        config: {
            type: DataTypes.TEXT,
            allowNull: false,
        },
        templateFile: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        enabled: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true,
        },
        sortOrder: {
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
    },
    {
        modelName: "format_presets",
        underscored: true,
    }
);

export default FormatPreset;