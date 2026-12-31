/**
 * A throwaway database for working on this computer: `npm run db:local`.
 *
 * It answers on http://localhost:4444 the way Neon does, from memory, so the
 * whole site (orders, photos, reviews) can be tried without the live database.
 * Start it, then in another terminal run the site with
 *   DATABASE_URL=postgres://local:local@localhost:4444/rla
 * Everything in it is gone when it stops.
 */
import { createServer } from "node:http";
import { createNeonEmulator } from "../tests/helpers/neon-emulator";

const port = Number(process.env.LOCAL_DB_PORT ?? 4444);
const emulator = createNeonEmulator();

createServer((request, response) => {
  const chunks: Buffer[] = [];
  request.on("data", (chunk: Buffer) => chunks.push(chunk));
  request.on("end", async () => {
    let status = 400;
    let json: unknown = { message: "Send a POST with a JSON body to /sql" };
    if (request.method === "POST") {
      try {
        ({ status, json } = await emulator.handle(JSON.parse(Buffer.concat(chunks).toString("utf8"))));
      } catch (error) {
        json = { message: String(error) };
      }
    }
    response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(json));
  });
}).listen(port, "127.0.0.1", () => {
  console.log(`Local database ready on http://localhost:${port} (in memory; it is empty until the site's setup runs)`);
});
