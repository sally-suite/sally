import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "./db";

interface SessionTreeAttributes {
  sessionId: string;
  tree: any; // JSONB — IChatTreeSnapshot
  createdAt?: Date;
  updatedAt?: Date;
}

interface SessionTreeCreationAttributes extends Optional<SessionTreeAttributes, "tree"> {}

class SessionTree
  extends Model<SessionTreeAttributes, SessionTreeCreationAttributes>
  implements SessionTreeAttributes {
  public sessionId!: string;
  public tree!: any;
  public createdAt?: Date;
  public updatedAt?: Date;
}

(SessionTree as any).init(
  {
    sessionId: {
      type: DataTypes.STRING,
      primaryKey: true,
    },
    tree: {
      type: DataTypes.JSONB,
      allowNull: true,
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
    modelName: "session_trees",
    underscored: true,
  }
);

export default SessionTree;
