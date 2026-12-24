import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from './db';

interface ProjectContentSourceAttributes {
  id: string;
  projectId: number;
  /** Per-user scope for default project (id === 0); empty string for shared team projects. */
  scopeEmail: string;
  typeId: string;
  title?: string | null;
  enabled: boolean;
  sortOrder: number;
  config: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

type ProjectContentSourceCreation = Optional<
  ProjectContentSourceAttributes,
  'title' | 'enabled' | 'sortOrder' | 'config'
>;

export class ProjectContentSourceModel
  extends Model<ProjectContentSourceAttributes, ProjectContentSourceCreation>
  implements ProjectContentSourceAttributes {
  public id!: string;
  public projectId!: number;
  public scopeEmail!: string;
  public typeId!: string;
  public title?: string | null;
  public enabled!: boolean;
  public sortOrder!: number;
  public config!: Record<string, unknown>;
  public createdAt!: string;
  public updatedAt!: string;
}

const ProjectContentSource = sequelize.define<ProjectContentSourceModel>(
  'project_content_source',
  {
    id: {
      type: DataTypes.STRING,
      primaryKey: true,
    },
    projectId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    scopeEmail: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: '',
    },
    typeId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    enabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    sortOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    config: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: {},
    },
    createdAt: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    updatedAt: {
      type: DataTypes.STRING,
      allowNull: false,
    },
  },
  {
    tableName: 'project_content_sources',
    underscored: true,
    indexes: [
      {
        unique: true,
        name: 'project_content_sources_project_scope_type',
        fields: ['project_id', 'scope_email', 'type_id'],
      },
    ],
  },
);

export default ProjectContentSource;