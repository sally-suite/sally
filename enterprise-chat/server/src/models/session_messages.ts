import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "./db";

// Interface representing the attributes of a split session message
interface SessionMessageAttributes {
  id: number;
  sessionId: string;
  seq: number;
  role: string;
  type: string;
  content: any; // JSONB
  sender: any; // JSONB
  mentions: any; // JSONB
  context: string | null;
  contextItems: any; // JSONB
  tool: any; // JSONB
  position: string | null;
  isDeleted: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

interface SessionMessageCreationAttributes
  extends Optional<
    SessionMessageAttributes,
    "id" | "role" | "type" | "isDeleted" | "sender" | "mentions" | "contextItems" | "tool"
  > {}

class SessionMessage
  extends Model<SessionMessageAttributes, SessionMessageCreationAttributes>
  implements SessionMessageAttributes {
  public id!: number;
  public sessionId!: string;
  public seq!: number;
  public role!: string;
  public type!: string;
  public content!: any;
  public sender!: any;
  public mentions!: any;
  public context!: string | null;
  public contextItems!: any;
  public tool!: any;
  public position!: string | null;
  public isDeleted!: boolean;
  public createdAt?: Date;
  public updatedAt?: Date;
}

(SessionMessage as any).init(
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    sessionId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    seq: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    role: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    type: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    content: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    sender: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    mentions: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    context: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    contextItems: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    tool: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    position: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    isDeleted: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
    updatedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    modelName: "session_messages",
    underscored: true,
    indexes: [
      { name: "session_messages_session_id_seq", fields: ["session_id", "seq"] },
      { name: "session_messages_session_id_created", fields: ["session_id", "created_at"] },
    ],
  }
);

export default SessionMessage;
