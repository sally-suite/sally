/**
 * models/zotero.ts — Zotero 配置与项目关联表
 *
 * - zotero_account_configs: 账号级连接配置（一个 email 一份，API Key 只配一次）
 * - zotero_project_links:   项目级关联（每个项目绑定一个库/分类）
 */

import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

export class ZoteroAccountConfigModel extends Model {
    public id!: number;
    public email!: string;
    public mode!: string; // 'local' | 'remote'
    public url?: string; // local API base url
    public user_id?: string; // remote: zotero userId
    public api_key?: string; // remote: zotero api key
    public createdAt?: Date;
    public updatedAt?: Date;
}

export const ZoteroAccountConfig = sequelize.define<ZoteroAccountConfigModel>(
    'zotero_account_config',
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        email: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true,
        },
        mode: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'local',
        },
        url: {
            type: DataTypes.STRING,
            allowNull: true,
            defaultValue: 'http://localhost:23119/api',
        },
        user_id: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        api_key: {
            type: DataTypes.STRING,
            allowNull: true,
        },
    },
    {
        tableName: 'zotero_account_configs',
        timestamps: true,
    }
);

export class ZoteroProjectLinkModel extends Model {
    public id!: number;
    public email!: string;
    public project_id!: number;
    public library_scope!: string; // 'my' | 'group:<groupID>'
    public collection_key?: string; // null = whole library
    public collection_name?: string;
    public createdAt?: Date;
    public updatedAt?: Date;
}

export const ZoteroProjectLink = sequelize.define<ZoteroProjectLinkModel>(
    'zotero_project_link',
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
        project_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },
        library_scope: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'my',
        },
        collection_key: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        collection_name: {
            type: DataTypes.STRING,
            allowNull: true,
        },
    },
    {
        tableName: 'zotero_project_links',
        timestamps: true,
    }
);

export default { ZoteroAccountConfig, ZoteroProjectLink };
