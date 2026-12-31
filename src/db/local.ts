import { neonConfig } from "@neondatabase/serverless";

/**
 * When DATABASE_URL names this computer (`localhost`), queries go to the
 * throwaway database started by `npm run db:local` instead of to Neon.
 * Any other address is left alone, so the live site is never affected.
 */
export function pointAtLocalDatabase(url: string): void {
  const { hostname, port } = new URL(url);
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    neonConfig.fetchEndpoint = `http://${hostname}:${port || 4444}/sql`;
  }
}
