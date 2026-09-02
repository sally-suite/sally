import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "./db";

interface SessionMemoryAttributes {
  sessionId: string;
  memoryKey: string;
  value: any; // JSONB — the full IMessageBody memory entry
  seq: number;
  createdAt?: Date;
  updatedAt?: Date;
}

interface SessionMemoryCreationAttributes
  extends Optional<SessionMemoryAttributes, "seq"> {}

class SessionMemory
  extends Model<SessionMemoryAttributes, SessionMemoryCreationAttributes>
  implements SessionMemoryAttributes {
  public sessionId!: string;
  public memoryKey!: string;
  public value!: any;
  public seq!: number;
  public createdAt?: Date;
  public updatedAt?: Date;
}

(SessionMemory as any).init(
  {
    sessionId: {
      type: DataTypes.STRING,
      primaryKey: true,
    },
    memoryKey: {
      type: DataTypes.STRING,
      primaryKey: true,
    },
    value: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    seq: {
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
    },
  },
  {
    sequelize,
    modelName: "session_memory",
    underscored: true,
  }
);

export default SessionMemory;
