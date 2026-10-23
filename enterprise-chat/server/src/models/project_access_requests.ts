import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from './db';
import type { ProjectMemberRole } from './project_members';

export type AccessRequestStatus = 'pending' | 'approved' | 'rejected';

interface ProjectAccessRequestAttributes {
  id: number;
  projectId: number;
  requesterEmail: string;
  requestedRole: ProjectMemberRole;
  status: AccessRequestStatus;
  message: string | null;
  reviewedBy: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

type ProjectAccessRequestCreation = Optional<
  ProjectAccessRequestAttributes,
  'id' | 'requestedRole' | 'status' | 'message' | 'reviewedBy'
>;

export class ProjectAccessRequestModel
  extends Model<ProjectAccessRequestAttributes, ProjectAccessRequestCreation>
  implements ProjectAccessRequestAttributes
{
  public id!: number;
  public projectId!: number;
  public requesterEmail!: string;
  public requestedRole!: ProjectMemberRole;
  public status!: AccessRequestStatus;
  public message!: string | null;
  public reviewedBy!: string | null;
}

const ProjectAccessRequest = sequelize.define<ProjectAccessRequestModel>(
  'project_access_request',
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
    requesterEmail: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    requestedRole: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'editor',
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
    tableName: 'project_access_requests',
    indexes: [
      { unique: true, fields: ['projectId', 'requesterEmail'] },
      { fields: ['projectId', 'status'] },
    ],
  },
);

export default ProjectAccessRequest;
