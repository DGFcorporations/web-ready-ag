import { drizzle } from "drizzle-orm/mysql2";
import { env } from "../lib/env";
import * as schema from "@db/schema";
import * as relations from "@db/relations";

const fullSchema = { ...schema, ...relations };

let instance: ReturnType<typeof drizzle<typeof fullSchema>> | undefined;
let activeUrl: string | undefined;

export function resolveDatabaseUrl(hyperdriveConnectionString?: string): string {
  return (
    hyperdriveConnectionString?.trim() ||
    process.env.HYPERDRIVE_CONNECTION_STRING?.trim() ||
    env.databaseUrl
  );
}

export function getDb(hyperdriveConnectionString?: string) {
  const targetUrl = resolveDatabaseUrl(hyperdriveConnectionString);
  if (!instance || activeUrl !== targetUrl) {
    instance = drizzle(targetUrl, {
      mode: "planetscale",
      schema: fullSchema,
    });
    activeUrl = targetUrl;
  }
  return instance;
}
