import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from './db';

export type DocumentShareGuestStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

interface DocumentShareGuestAttributes {
  id: number;
  shareId: number;
  guestEmail: string;
  status: DocumentShareGuestStatus;
  message: string | null;
  reviewedBy: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

type DocumentShareGuestCreation = Optional<
  DocumentShareGuestAttributes,
  'id' | 'status' | 'message' | 'reviewedBy'
>;

export class DocumentShareGuestModel
  extends Model<DocumentShareGuestAttributes, DocumentShareGuestCreation>
  implements DocumentShareGuestAttributes
{
  public id!: number;
  public shareId!: number;
  public guestEmail!: string;
  public status!: DocumentShareGuestStatus;
  public message!: string | null;
  public reviewedBy!: string | null;
}

const DocumentShareGuest = sequelize.define<DocumentShareGuestModel>(
  'document_share_guest',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    shareId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    guestEmail: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'pending',
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    reviewedBy: {
      type: DataTypes.STRING,
      allowNull: true,
    },
  },
  {
    tableName: 'document_share_guests',
    indexes: [
      { unique: true, fields: ['shareId', 'guestEmail'] },
      { fields: ['shareId', 'status'] },
    ],
  },
);

export default DocumentShareGuest;
