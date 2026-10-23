import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from './db';

export type ProjectMemberRole = 'editor' | 'viewer';

interface ProjectMemberAttributes {
  id: number;
  projectId: number;
  memberEmail: string;
  role: ProjectMemberRole;
  invitedBy: string;
  createdAt?: Date;
  updatedAt?: Date;
}

type ProjectMemberCreation = Optional<ProjectMemberAttributes, 'id' | 'role'>;

export class ProjectMemberModel extends Model<ProjectMemberAttributes, ProjectMemberCreation>
  implements ProjectMemberAttributes {
  public id!: number;
  public projectId!: number;
  public memberEmail!: string;
  public role!: ProjectMemberRole;
  public invitedBy!: string;
}

const ProjectMember = sequelize.define<ProjectMemberModel>(
  'project_member',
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
    memberEmail: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    role: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'editor',
    },
    invitedBy: {
      type: DataTypes.STRING,
      allowNull: false,
    },
  },
  {
    tableName: 'project_members',
    indexes: [
      { unique: true, fields: ['projectId', 'memberEmail'] },
      { fields: ['memberEmail'] },
    ],
  },
);

export default ProjectMember;
