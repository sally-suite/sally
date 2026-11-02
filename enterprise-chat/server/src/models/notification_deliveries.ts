import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from './db';

export type NotificationDeliveryStatus =
  | 'pending'
  | 'sending'
  | 'sent'
  | 'skipped'
  | 'failed';

export type NotificationChannelName = 'inbox' | 'email';

interface NotificationDeliveryAttributes {
  id: number;
  notificationId: number | null;
  channel: NotificationChannelName;
  status: NotificationDeliveryStatus;
  attempts: number;
  lastError: string | null;
  detail: Record<string, unknown>;
  recipientEmail: string;
  scheduledAt: Date;
  sentAt: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

type NotificationDeliveryCreation = Optional<
  NotificationDeliveryAttributes,
  'id' | 'notificationId' | 'status' | 'attempts' | 'lastError' | 'detail' | 'sentAt'
>;

export class NotificationDeliveryModel
  extends Model<NotificationDeliveryAttributes, NotificationDeliveryCreation>
  implements NotificationDeliveryAttributes
{
  public id!: number;
  public notificationId!: number | null;
  public channel!: NotificationChannelName;
  public status!: NotificationDeliveryStatus;
  public attempts!: number;
  public lastError!: string | null;
  public detail!: Record<string, unknown>;
  public recipientEmail!: string;
  public scheduledAt!: Date;
  public sentAt!: Date | null;
}

/**
 * Per (notification × channel) delivery record. Adding a new channel only
 * introduces a new `channel` value — no schema change.
 * `scheduled_at` doubles as the durable delayed-delivery queue (anti-disturb
 * window for emails); the dispatcher scans pending rows that are due.
 */
const NotificationDelivery = sequelize.define<NotificationDeliveryModel>(
  'notification_delivery',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    notificationId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    channel: {
      type: DataTypes.STRING(32),
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(16),
      allowNull: false,
      defaultValue: 'pending',
    },
    attempts: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    lastError: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    detail: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
    recipientEmail: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    scheduledAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    sentAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'notification_deliveries',
    underscored: true,
    indexes: [
      { fields: ['notification_id', 'channel'] },
      { fields: ['status', 'scheduled_at'], name: 'notification_deliveries_status_scheduled' },
    ],
  },
);

export default NotificationDelivery;
