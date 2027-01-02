import { mock } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import type { Db } from "../../src/db/client";
import { orders, staff as staffTable } from "../../src/db/schema";
import { preparePhoto, type PreparedImage } from "../../src/features/media/images";
import { saveOrder, type NewOrder } from "../../src/features/orders/save";
import type { Staff } from "../../src/features/staff/store";
import { createNeonTestDatabase } from "./neon-database";
import { request } from "./next-server";

/*
 * What the tests of Studio's orders share. Every customer here is made up and
 * says so in the name; the phone numbers belong to nobody.
 */

/** A fresh database with the owner and two staff members. */
export async function orderStudio() {
  const { db } = await createNeonTestDatabase();
  const person = (name: string, role: "owner" | "staff") => ({ login: `${name}@example.com`.toLowerCase(), name, passwordHash: "x", role });
  const people = (await db
    .insert(staffTable)
    .values([person("Owner", "owner"), person("Helper", "staff"), person("Another", "staff")])
    .returning({ id: staffTable.id, login: staffTable.login, name: staffTable.name, role: staffTable.role })) as Staff[];
  return { db, owner: people[0], helper: people[1], another: people[2] };
}

export const testOrder = (change: Partial<NewOrder> = {}): NewOrder => ({
  name: "Test Customer One",
  phone: "919000000001",
  addressLine1: "1 Test Road",
  addressLine2: "",
  city: "Surat",
  state: "Gujarat",
  pincode: "395007",
  notes: "",
  quantity: 1,
  answers: [{ question: "Colour direction", answer: "Deep green" }],
  productId: null,
  productName: "Test piece",
  priceInr: null,
  locale: "en",
  photos: [],
  ...change,
});

/** Saves an order as the website does, and answers with its ID and its id in the database. */
export async function placeOrder(db: Db, change: Partial<NewOrder> = {}, now?: Date): Promise<{ code: string; id: string }> {
  const code = await saveOrder(db, testOrder(change), now);
  const [{ id }] = await db.select({ id: orders.id }).from(orders).where(eq(orders.orderCode, code));
  return { code, id };
}

export async function testPhoto(colour = "#123d32"): Promise<PreparedImage> {
  const photo = await preparePhoto(await sharp({ create: { width: 300, height: 200, channels: 3, background: colour } }).jpeg().toBuffer());
  if (!photo) throw new Error("The test photo could not be made");
  return photo;
}

type Send = (address: unknown, init?: { body?: unknown }) => Promise<Response>;

/** Does something just before the next request that holds `part` reaches the database, as another person would who presses a button in the same moment. */
export function meanwhile(part: string, task: () => Promise<unknown>) {
  const send = neonConfig.fetchFunction as Send;
  neonConfig.fetchFunction = async (address: unknown, init?: { body?: unknown }) => {
    if (String(init?.body).includes(part)) {
      neonConfig.fetchFunction = send;
      await task();
    }
    return send(address, init);
  };
}

/** Loses the connection at the next request that holds `part`: on the way there, or on the way back (`arrives`), when the database has done it. */
export function loseConnection(part: string, { arrives }: { arrives: boolean }) {
  const send = neonConfig.fetchFunction as Send;
  neonConfig.fetchFunction = async (address: unknown, init?: { body?: unknown }) => {
    if (!String(init?.body).includes(part)) return send(address, init);
    neonConfig.fetchFunction = send;
    if (arrives) await send(address, init);
    throw new Error("The connection was lost");
  };
}

/** Runs a task and answers with everything it wrote to the server's log, as the host would keep it. */
export async function serverLog(task: () => Promise<unknown>): Promise<string> {
  const log = mock.method(console, "error", () => {});
  try {
    await task();
    return log.mock.calls.map(({ arguments: words }) => words.map((word) => (word instanceof Error ? `${word.stack} ${JSON.stringify(word)}` : String(word))).join(" ")).join("\n");
  } finally {
    log.mock.restore();
  }
}

/** A form as the browser sends it. A list sends the field several times. */
export function form(fields: Record<string, string | string[] | File[]>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) for (const one of [value].flat()) data.append(name, one);
  return data;
}

/** Stands in for the login check of a route handler (src/lib/auth/session.ts), which answers by itself when nobody is logged in. */
export const getCurrentStaff = async (): Promise<Staff | null> => request.staff ?? null;
