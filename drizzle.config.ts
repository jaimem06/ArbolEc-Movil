import { defineConfig } from "drizzle-kit";
import 'dotenv/config';

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dialect: "sqlite",
  driver: "expo",

  dbCredentials: {
    url: process.env.DATABASE_URL || "arbolec.db",
  },
});