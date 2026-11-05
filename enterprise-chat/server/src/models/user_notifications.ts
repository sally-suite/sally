import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from './db';

export type UserNotificationType =
  | 'project_access_request'
  | 'project_access_approved'
  | 'project_access_rejected'
  | 'document_share_request'
  | 'document_share_approved'
  | 'document_share_rejected'
  | 'document_share_revoked'
  | 'document_share_invited'
  | 'document_mention';

export type UserNotificationActionStatus = 'open' | 'resolved' | 'none';

interface UserNotificationAttributes {
  id: number;
  recipientEmail: string;
  type: UserNotificationType;
  dedupeKey: string | null;
  projectId: number | null;
  projectName: string | null;
  title: string;
  summary: string;
  actorEmail: string | null;
  payload: Record<string, unknown>;
  actionRequired: boolean;
  actionStatus: UserNotificationActionStatus;
  readAt: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

type UserNotificationCreation = Optional<
  UserNotificationAttributes,
  'id' | 'dedupeKey' | 'projectId' | 'projectName' | 'actorEmail' | 'payload' | 'actionRequired' | 'actionStatus' | 'readAt'
>;

export class UserNotificationModel
  extends Model<UserNotificationAttributes, UserNotificationCreation>
  implements UserNotificationAttributes
{
  public id!: number;
  public recipientEmail!: string;
  public type!: UserNotificationType;
  public dedupeKey!: string | null;
  public projectId!: number | null;
  public projectName!: string | null;
  public title!: string;
  public summary!: string;
  public actorEmail!: string | null;
  public payload!: Record<string, unknown>;
  public actionRequired!: boolean;
  public actionStatus!: UserNotificationActionStatus;
  public readAt!: Date | null;
}

const UserNotification = sequelize.define<UserNotificationModel>(
  'user_notification',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    recipientEmail: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    type: {
      type: DataTypes.STRING(48),
      allowNull: false,
    },
    dedupeKey: {
      type: DataTypes.STRING(256),
      allowNull: true,
    },
    projectId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    projectName: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    summary: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    actorEmail: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    payload: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
    actionRequired: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    actionStatus: {
      type: DataTypes.STRING(16),
      allowNull: false,
      defaultValue: 'none',
    },
    readAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'user_notifications',
    underscored: true,
    indexes: [
      { fields: ['recipient_email', 'created_at'] },
      { fields: ['recipient_email', 'action_status'] },
      { unique: true, fields: ['recipient_email', 'dedupe_key'], name: 'user_notifications_recipient_dedupe' },
    ],
  },
);

export default UserNotification;
