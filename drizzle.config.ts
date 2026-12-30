import { defineConfig } from "drizzle-kit";

// Loads DATABASE_URL from .env.local when run from the terminal.
try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local: the variable must already be set in the environment.
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./db/migrations",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
});
