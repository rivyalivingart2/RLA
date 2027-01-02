import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Db } from "@/db/client";
import { activityLog, redirects, revisions, staff as staffTable } from "@/db/schema";
import type { Staff } from "@/features/staff/store";
import { revisionsShown, type Conflict, type DraftEnvelope, type RevisionRow, type RevisionSnapshot } from "./types";

/*
 * The parts of "draft, preview, publish" that are the same for everything
 * that is edited with a draft: products, pages, articles, questions,
 * creations, testimonials and the sections of the home page. Each kind adds
 * its own table and its own document (src/features/products/studio.ts,
 * src/features/content/records.ts).
 */

/** Which record a line of the history belongs to, such as `product` DP001. */
export type Entity = { type: string; id: string };

/** A document as it waits in a `draft` column. */
export const asDraft = <Doc>(doc: Doc, staff: Staff, now: Date): DraftEnvelope<Doc> => ({ doc, savedBy: { id: staff.id, name: staff.name }, savedAt: now.toISOString() });

/* -------------------------------------------------------------------------- */
/* The two-editors guard                                                       */
/* -------------------------------------------------------------------------- */

const savedSchema = z.object({ savedBy: z.object({ name: z.string() }), savedAt: z.iso.datetime() });

/**
 * Who changed a record last, for the person whose save was refused. The name
 * is given only when the last change is known to be theirs: the draft's
 * saver, or the person who published. After any other change it is "someone".
 */
export async function conflictOf(db: Db, entity: Entity, row: { version: number; draft: unknown; updatedAt: Date }): Promise<Conflict> {
  const conflict = (by: string, at: string): Conflict => ({ ok: false, reason: "conflict", version: row.version, by, at });
  const lastChange = row.updatedAt.getTime();
  const draft = savedSchema.safeParse(row.draft).data;
  if (draft && Date.parse(draft.savedAt) === lastChange) return conflict(draft.savedBy.name, draft.savedAt);
  const [revision] = await db
    .select({ createdAt: revisions.createdAt, staffName: staffTable.name })
    .from(revisions)
    .leftJoin(staffTable, eq(revisions.staffId, staffTable.id))
    .where(ofEntity(entity))
    .orderBy(desc(revisions.createdAt))
    .limit(1);
  if (revision?.staffName && revision.createdAt.getTime() === lastChange) return conflict(revision.staffName, revision.createdAt.toISOString());
  return conflict("someone", row.updatedAt.toISOString());
}

/**
 * The statement that fails the whole batch (a division by zero, see
 * `wasStopped` in src/lib/storage) unless the record is still at the version the person loaded.
 * It holds the row until the end, so nothing after it can run against someone
 * else's save. Put it first: a batch over HTTP is one transaction, but there
 * is no way to look at an answer halfway.
 */
export const holdVersion = (db: Db, table: PgTable, key: PgColumn, id: string, version: PgColumn, loaded: number) =>
  db.execute(sql`select 1 / count(*) as current from (select 1 from ${table} where ${key} = ${id} and ${version} = ${loaded} for update) as held`);

/**
 * For what is saved at once and has no count of its saves (a library item, the
 * settings): true in the database while a text still reads like this. A
 * language left out and an empty one are the same.
 */
export const readsAs = (column: PgColumn, text: { en?: string | null; hi?: string | null; gu?: string | null } | null | undefined): SQL =>
  sql`(coalesce(${column}->>'en', ''), coalesce(${column}->>'hi', ''), coalesce(${column}->>'gu', '')) = (${text?.en ?? ""}, ${text?.hi ?? ""}, ${text?.gu ?? ""})`;

/** Who made such a change last, and when (ISO time), from the lines its action writes in the activity log. */
export async function lastChangeBy(db: Db, action: string, entity?: Entity): Promise<{ by: string; at: string } | undefined> {
  const [line] = await db
    .select({ by: activityLog.staffName, at: activityLog.createdAt })
    .from(activityLog)
    .where(and(eq(activityLog.action, action), entity && eq(activityLog.entityType, entity.type), entity && eq(activityLog.entityId, entity.id)))
    .orderBy(desc(activityLog.createdAt))
    .limit(1);
  return line && { by: line.by, at: line.at.toISOString() };
}

/** The name of the database rule that a failed statement broke, such as `products_slug_unique`, whether or not Drizzle wrapped the error. */
export function brokenRule(error: unknown): string | undefined {
  const source: unknown = error instanceof Error && error.cause ? error.cause : error;
  return typeof source === "object" && source !== null && "constraint" in source && typeof source.constraint === "string" ? source.constraint : undefined;
}

/* -------------------------------------------------------------------------- */
/* Addresses that changed                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The statements that lead visitors on from an address they may know to the
 * new one, without the language part: `/journal/old` to `/journal/new`. Every
 * older address that led to the old one leads straight to the new one.
 *
 * They are not marked permanent. A browser keeps a permanent redirect for
 * good, so when the owner puts an old address back, whoever had opened it in
 * between would be sent round in a circle.
 */
export const leadOn = (db: Db, oldPath: string, newPath: string) =>
  [
    db.update(redirects).set({ toPath: newPath }).where(eq(redirects.toPath, oldPath)),
    db
      .insert(redirects)
      .values({ fromPath: oldPath, toPath: newPath, permanent: false })
      .onConflictDoUpdate({ target: redirects.fromPath, set: { toPath: newPath, permanent: false } }),
  ] as const;

/* -------------------------------------------------------------------------- */
/* The order of a list, which is saved at once                                 */
/* -------------------------------------------------------------------------- */

/** True when two lists hold the same ids, whatever their order: what somebody arranged is then all that is there now. */
export function sameMembers(one: readonly string[], other: readonly string[]): boolean {
  const sorted = (ids: readonly string[]) => [...ids].sort().join();
  return sorted(one) === sorted(other);
}

/** Gives the rows the places 1, 2, 3 in the order of their ids. In one statement, so two people arranging at once never leave a mix of both. */
export const placeInOrder = (db: Db, table: PgTable, id: PgColumn, order: readonly string[]) => {
  const places = order.map((key, index) => sql`(${key}::uuid, ${index + 1}::integer)`);
  return db.execute(sql`update ${table} set sort_order = placed.place from (values ${sql.join(places, sql`, `)}) as placed (id, place) where ${id} = placed.id`);
};

/* -------------------------------------------------------------------------- */
/* The edit history                                                            */
/* -------------------------------------------------------------------------- */

const ofEntity = ({ type, id }: Entity) => and(eq(revisions.entityType, type), eq(revisions.entityId, id));
const changedSchema = z.array(z.string()).catch([]);

/** The statement that keeps one version in the history. `staff` is null for what was there before Studio kept any. */
export const keepRevision = <Doc>(db: Db, entity: Entity, snapshot: RevisionSnapshot<Doc>, staff: Staff | null, createdAt: Date) =>
  db.insert(revisions).values({ entityType: entity.type, entityId: entity.id, snapshot, staffId: staff?.id ?? null, createdAt });

/** The query that finds out whether a record has any history yet. */
export const anyRevision = (db: Db, entity: Entity) => db.select({ id: revisions.id }).from(revisions).where(ofEntity(entity)).limit(1);

/** The latest published versions of a record, newest first. */
export async function listRevisionsOf(db: Db, entity: Entity): Promise<RevisionRow[]> {
  const rows = await db
    .select({ id: revisions.id, createdAt: revisions.createdAt, staffName: staffTable.name, changed: sql<unknown>`${revisions.snapshot}->'changed'` })
    .from(revisions)
    .leftJoin(staffTable, eq(revisions.staffId, staffTable.id))
    .where(ofEntity(entity))
    .orderBy(desc(revisions.createdAt), desc(revisions.id))
    .limit(revisionsShown);
  return rows.map((row) => ({ id: row.id, createdAt: row.createdAt, staffName: row.staffName ?? "", changed: changedSchema.parse(row.changed) }));
}

/** The document of an earlier version, or nothing when the record has no such version or it cannot be read any more. `revisionId` must be shaped like a database id. */
export async function readRevision<Doc>(db: Db, entity: Entity, revisionId: string, schema: z.ZodType<Doc>): Promise<Doc | undefined> {
  const [revision] = await db
    .select({ snapshot: revisions.snapshot })
    .from(revisions)
    .where(and(eq(revisions.id, revisionId), ofEntity(entity)))
    .limit(1);
  return z.object({ doc: schema }).safeParse(revision?.snapshot).data?.doc;
}
