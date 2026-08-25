export const POSTGRES_HOST =
    process.env.POSTGRES_HOST || "localhost";
export const POSTGRES_PORT =
    parseInt(process.env.POSTGRES_PORT || "5432", 10);
export const POSTGRES_PASSWORD =
    process.env.POSTGRES_PASSWORD || "";
export const POSTGRES_URL =
    process.env.POSTGRES_URL || "";
export const POSTGRES_USER =
    process.env.POSTGRES_USER || "sally";
export const POSTGRES_DATABASE = process.env.POSTGRES_DATABASE || "sallysuite";