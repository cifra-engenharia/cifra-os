import type { PoolConfig } from "pg";

export function applicationPoolConfig(
  connectionString: string,
  schema: string,
): PoolConfig {
  return {
    connectionString,
    options: `-c search_path=${schema}`,
    // Each serverless instance owns its own pool. Keep one session per instance.
    max: 1,
    idleTimeoutMillis: 1_000,
    connectionTimeoutMillis: 10_000,
  };
}
