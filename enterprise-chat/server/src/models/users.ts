import { DataTypes, Model, Optional } from "sequelize";

import sequelize from "./db";

export const UserM = {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: { type: DataTypes.STRING },
  email: { type: DataTypes.STRING, unique: "email" },
  emailVerified: { type: DataTypes.DATE },
  image: { type: DataTypes.STRING },
  passwordHash: { type: DataTypes.STRING },
  isAdmin: { type: DataTypes.BOOLEAN, defaultValue: false },
  enabled: { type: DataTypes.BOOLEAN, defaultValue: true },
}


// Interface representing the attributes of the User model
interface UserAttributes {
  id: string;
  name: string;
  email: string;
  image?: string;
  registrationDate: Date;
  emailVerified?: Date;
  passwordHash?: string;
  isAdmin?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

// Interface representing the creation attributes of the User model
interface UserCreationAttributes extends Optional<UserAttributes, "id"> { }

export class User
  extends Model<UserAttributes, UserCreationAttributes>
  implements UserAttributes {
  public id!: string;
  public name!: string;
  public email!: string;
  public image?: string;
  public emailVerified?: Date;
  public passwordHash?: string;
  public isAdmin?: boolean;
  public enabled?: boolean;
  public registrationDate!: Date;
  public createdAt?: Date;
  public updatedAt?: Date;
}


export default sequelize.define<User>(
  "user",
  {
    ...UserM,
    registrationDate: {
      type: DataTypes.DATE,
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
    modelName: "users",
    underscored: true,
  }
)
