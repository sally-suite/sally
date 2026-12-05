import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from './db';

interface DocumentThreadMessageAttributes {
  id: number;
  projectId: number;
  filePath: string;
  seq: number;
  msgId: string;
  browserSessionId: string;
  authorEmail: string;
  message: Record<string, unknown>;
  createdAt?: Date;
  updatedAt?: Date;
}

type DocumentThreadMessageCreation = Optional<
  DocumentThreadMessageAttributes,
  'id' | 'createdAt' | 'updatedAt'
>;

export class DocumentThreadMessageModel
  extends Model<DocumentThreadMessageAttributes, DocumentThreadMessageCreation>
  implements DocumentThreadMessageAttributes
{
  public id!: number;
  public projectId!: number;
  public filePath!: string;
  public seq!: number;
  public msgId!: string;
  public browserSessionId!: string;
  public authorEmail!: string;
  public message!: Record<string, unknown>;
}

const DocumentThreadMessage = sequelize.define<DocumentThreadMessageModel>(
  'document_thread_message',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    projectId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    filePath: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    seq: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    msgId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    browserSessionId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    authorEmail: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    message: {
      type: DataTypes.JSON,
      allowNull: false,
    },
  },
  {
    tableName: 'document_thread_messages',
    indexes: [
      { unique: true, fields: ['projectId', 'filePath', 'msgId'] },
      { fields: ['projectId', 'filePath', 'seq'] },
    ],
  },
);

export default DocumentThreadMessage;
