/**
 * models/endnote.ts — EndNote project library link (local .enl path per project).
 */

import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

export class EndNoteProjectLinkModel extends Model {
    public id!: number;
    public email!: string;
    public project_id!: number;
    public library_path!: string;
    public createdAt?: Date;
    public updatedAt?: Date;
}

export const EndNoteProjectLink = sequelize.define<EndNoteProjectLinkModel>(
    'endnote_project_link',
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
            unique: true,
        },
        library_path: {
            type: DataTypes.STRING,
            allowNull: false,
        },
    },
    {
        tableName: 'endnote_project_links',
        timestamps: true,
    },
);

export default { EndNoteProjectLink };