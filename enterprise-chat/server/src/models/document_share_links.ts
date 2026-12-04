import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from './db';

export type DocumentShareLinkMode = 'view_only' | 'request_edit';

interface DocumentShareLinkAttributes {
  id: number;
  token: string;
  projectId: number;
  filePath: string;
  ownerEmail: string;
  linkMode: DocumentShareLinkMode;
  enabled: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

type DocumentShareLinkCreation = Optional<
  DocumentShareLinkAttributes,
  'id' | 'enabled' | 'linkMode'
>;

export class DocumentShareLinkModel
  extends Model<DocumentShareLinkAttributes, DocumentShareLinkCreation>
  implements DocumentShareLinkAttributes
{
  public id!: number;
  public token!: string;
  public projectId!: number;
  public filePath!: string;
  public ownerEmail!: string;
  public linkMode!: DocumentShareLinkMode;
  public enabled!: boolean;
}

const DocumentShareLink = sequelize.define<DocumentShareLinkModel>(
  'document_share_link',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    token: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
    },
    projectId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    filePath: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    ownerEmail: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    linkMode: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'request_edit',
    },
    enabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: 'document_share_links',
    indexes: [
      { fields: ['projectId', 'filePath'] },
      { fields: ['ownerEmail'] },
    ],
  },
);

export default DocumentShareLink;
