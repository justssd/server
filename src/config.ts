import { MigrationConfig } from "drizzle-orm/migrator";

process.loadEnvFile();

function assert(value: unknown, name: string): asserts value {
    if (value === undefined || value === null) {
        throw new Error(`Missing environment variable: ${name}`);
    }
}

assert(process.env.DB_URL, 'DB_URL');
assert(process.env.JWT_SECRET, 'JWT_SECRET');

type APIConfig = {
    fileserverHits: number,
    db: DBConfig,
    auth: AuthConfig,
};

type AuthConfig = {
    secret: string,
};

type DBConfig = {
    url: string,
    migrationConfig: MigrationConfig,
}

export let config: APIConfig = {
    fileserverHits: 0,
    db: {
        url: process.env.DB_URL,
        migrationConfig: {
            migrationsFolder: "./src/db/migrations"
        },
    },
    auth: {
        secret: process.env.JWT_SECRET,
    },
};