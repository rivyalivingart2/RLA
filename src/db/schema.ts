/**
 * Tables of the existing Rivya database that this site reads.
 * Column names and types match the old site's database exactly; only the
 * tables the new code uses are declared. New tables are added below them.
 */
import { boolean, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/** One row per product. `published` is the version visitors see. */
export const catalogue = pgTable("rivya_catalogue", {
  productId: text("product_id").primaryKey(),
  draft: jsonb("draft").notNull(),
  published: jsonb("published"),
  version: integer("version").notNull(),
  publishedVersion: integer("published_version").notNull(),
  visible: boolean("visible").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

/** Single row (id 1) with the shop's contact details. */
export const businessSettings = pgTable("rivya_business_settings", {
  id: integer("id").primaryKey(),
  details: jsonb("details").notNull(),
  version: integer("version").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});
