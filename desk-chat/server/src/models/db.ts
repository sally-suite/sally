import { Sequelize } from "sequelize";
import path from "path";
import os from "os";
import fs from "fs";
import { POSTGRES_DATABASE, POSTGRES_HOST, POSTGRES_PASSWORD, POSTGRES_USER } from "../constants/db";

// 通过环境变量控制数据库类型，默认使用SQLite
const DATABASE_TYPE = process.env.DATABASE_TYPE || 'sqlite'; // 'postgres' 或 'sqlite'
const isProd = process.env.VERCEL_ENV === "production";

let db: Sequelize;

if (DATABASE_TYPE === 'postgres') {
  // PostgreSQL 配置
  console.log('Using PostgreSQL database');

  const pg = require("pg");

  db = new Sequelize(POSTGRES_DATABASE, POSTGRES_USER, POSTGRES_PASSWORD, {
    port: 5432,
    host: POSTGRES_HOST,
    dialect: "postgres",
    dialectModule: pg,
    define: {
      // timestamps: false, // Disable automatic timestamp fields (createdAt, updatedAt)
      // freezeTableName: true, // Prevent Sequelize from pluralizing table names
    },
    dialectOptions: isProd ? {
      ssl: {
        require: true,
        rejectUnauthorized: false // 忽略未经授权的证书
      }
    } : {},
    logging: process.env.NODE_ENV === 'development' ? console.log : false
  });
} else if (DATABASE_TYPE === 'sqlite') {
  // SQLite 配置
  console.log('Using SQLite database');

  const sqlite3 = require("sqlite3");

  // 获取用户主目录
  const userHome = os.homedir();

  // 创建应用数据目录路径
  const appDataDir = path.join(userHome, '.Sally'); // 替换为你的应用名称

  // 确保目录存在
  if (!fs.existsSync(appDataDir)) {
    fs.mkdirSync(appDataDir, { recursive: true });
  }

  // 数据库文件路径
  const dbPath = path.join(appDataDir, 'database.sqlite');

  db = new Sequelize({
    dialect: "sqlite",
    storage: dbPath,
    dialectModule: sqlite3,
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    define: {
      // timestamps: false, // 禁用自动时间戳字段（createdAt, updatedAt）
      // freezeTableName: true, // 防止 Sequelize 自动将表名复数化
    }
  });
} else {
  throw new Error(`Unsupported database type: ${DATABASE_TYPE}. Supported types: 'postgres', 'sqlite'`);
}

// 数据库连接测试和错误处理
db.authenticate()
  .then(() => {
    console.log(`${DATABASE_TYPE.toUpperCase()} database connection has been established successfully.`);
  })
  .catch(err => {
    console.error(`Unable to connect to the ${DATABASE_TYPE} database:`, err);
  });

// 导出数据库实例和配置信息
export default db;
export const dbConfig = {
  type: DATABASE_TYPE,
  isProduction: isProd
};