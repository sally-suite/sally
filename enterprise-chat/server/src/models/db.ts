import { Sequelize } from "sequelize";
import { POSTGRES_DATABASE, POSTGRES_HOST, POSTGRES_PASSWORD, POSTGRES_PORT, POSTGRES_USER } from "../constants/db";

// PostgreSQL is the only supported database for the self-hosted server.
const DATABASE_TYPE = process.env.DATABASE_TYPE || 'postgres';

if (DATABASE_TYPE !== 'postgres') {
  throw new Error(`Unsupported database type: ${DATABASE_TYPE}. The self-hosted server only supports 'postgres'.`);
}

const useSSL = process.env.POSTGRES_SSL === 'true' || process.env.VERCEL_ENV === 'production';

const db = new Sequelize(POSTGRES_DATABASE, POSTGRES_USER, POSTGRES_PASSWORD, {
  port: POSTGRES_PORT,
  host: POSTGRES_HOST,
  dialect: "postgres",
  dialectModule: require("pg"),
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
  dialectOptions: useSSL ? {
    ssl: {
      require: true,
      rejectUnauthorized: false, // allow self-signed / internal CA
    },
  } : {},
  logging: process.env.NODE_ENV === 'development' ? console.log : false,
});

// 数据库连接测试和错误处理
db.authenticate()
  .then(() => {
    console.log('PostgreSQL database connection has been established successfully.');
  })
  .catch(err => {
    console.error('Unable to connect to the PostgreSQL database:', err);
  });

export default db;
export const dbConfig = {
  type: DATABASE_TYPE,
  isProduction: process.env.NODE_ENV === 'production',
};
