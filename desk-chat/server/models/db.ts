import { Sequelize } from "sequelize";
import path from "path";
import os from "os";
import fs from "fs";
import sqlite3 from 'sqlite3';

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

console.log('===============')
console.log(dbPath)
console.log('===============')
const db = new Sequelize({
  dialect: "sqlite",
  storage: dbPath,
  dialectModule: sqlite3,
  logging: false, // 可选：关闭 SQL 日志输出
  define: {
    // timestamps: false, // 禁用自动时间戳字段（createdAt, updatedAt）
    // freezeTableName: true, // 防止 Sequelize 自动将表名复数化
  }
});

// 输出数据库路径信息（可选，用于调试）
console.log(`数据库存储路径: ${dbPath}`);

export default db;