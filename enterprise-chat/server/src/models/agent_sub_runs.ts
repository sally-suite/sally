import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "./db";

/**
 * Delegated sub-agent run index (design: docs/agent-loop-sub-agent-delegate-design.md
 * §6.2). One row per delegated child run: audit trail, conversation-tree status
 * badges, and orphan bookkeeping. Child sessions also exist as `sessions` rows
 * (parentSessionId column); this table carries delegate-specific metadata.
 */
interface AgentSubRunAttributes {
  childSessionId: string;
  email: string;
  parentSessionId: string;
  parentRunId: string;
  childRunId: string;
  agent: string;
  task: string;
  status: "running" | "completed" | "partial" | "error" | "cancelled";
  summary?: string | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  startedAt?: Date;
  endedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

interface AgentSubRunCreationAttributes
  extends Optional<AgentSubRunAttributes, "summary" | "promptTokens" | "completionTokens" | "totalTokens" | "startedAt" | "endedAt" | "createdAt" | "updatedAt"> {}

class AgentSubRun
  extends Model<AgentSubRunAttributes, AgentSubRunCreationAttributes>
  implements AgentSubRunAttributes {
  public childSessionId!: string;
  public email!: string;
  public parentSessionId!: string;
  public parentRunId!: string;
  public childRunId!: string;
  public agent!: string;
  public task!: string;
  public status!: AgentSubRunAttributes["status"];
  public summary?: string | null;
  public promptTokens?: number | null;
  public completionTokens?: number | null;
  public totalTokens?: number | null;
  public startedAt?: Date;
  public endedAt?: Date;
  public createdAt?: Date;
  public updatedAt?: Date;
}

(AgentSubRun as any).init(
  {
    childSessionId: {
      type: DataTypes.STRING,
      primaryKey: true,
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    parentSessionId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    parentRunId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    childRunId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    agent: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    task: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: "running",
    },
    summary: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    promptTokens: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    completionTokens: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    totalTokens: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    startedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    endedAt: {
      type: DataTypes.DATE,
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
    modelName: "agent_sub_runs",
    underscored: true,
    indexes: [
      { name: "agent_sub_runs_parent_session", fields: ["parent_session_id", "created_at"] },
    ],
  }
);

export default AgentSubRun;
