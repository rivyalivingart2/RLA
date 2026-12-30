/**
 * Tables of this website's own database.
 *
 * This project has its own Neon database. It shares nothing with the
 * RivyaLivingArt2.0 project: no tables, no connection, no file storage.
 * After changing this file run `npm run db:generate`. `npm run db:setup` applies it.
 */
import { boolean, date, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/** One row per product shown on the site. */
export const products = pgTable("products", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  subtitle: text("subtitle").notNull(),
  category: text("category").notNull(),
  tier: text("tier").notNull(),
  story: text("story").notNull(),
  material: text("material").notNull(),
  dimensions: text("dimensions").notNull(),
  /** Main picture, a path under public/ such as /media/name.webp. */
  image: text("image").notNull(),
  scene: text("scene"),
  /** [{ src, alt }] */
  gallery: jsonb("gallery").notNull().default([]),
  /** The questions asked on this product's order form. */
  fields: jsonb("fields").notNull().default([]),
  /** Whole rupees. Empty means the price is agreed with the customer. */
  priceInr: integer("price_inr"),
  visible: boolean("visible").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt,
  updatedAt,
});

/** Single row (id 1) with the shop's contact details, edited in Studio. */
export const siteSettings = pgTable("site_settings", {
  id: integer("id").primaryKey(),
  whatsapp: text("whatsapp"),
  phone: text("phone"),
  email: text("email"),
  mapUrl: text("map_url"),
  updatedAt,
});

/** One row per customer order. Product name and price are copied in, so later product edits do not change old orders. */
export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Short random code shown to the customer and used in links. */
  orderCode: text("order_code").notNull().unique(),
  /** new, contacted, confirmed, in_production, completed, cancelled */
  status: text("status").notNull().default("new"),
  productId: text("product_id").references(() => products.id, { onDelete: "set null" }),
  productName: text("product_name").notNull(),
  priceInr: integer("price_inr"),
  /** Answers to the product's own questions: { question label: answer }. */
  answers: jsonb("answers").notNull().default({}),
  customization: text("customization").notNull().default(""),
  neededBy: date("needed_by"),
  customerName: text("customer_name").notNull(),
  phone: text("phone").notNull(),
  addressLine1: text("address_line1").notNull(),
  addressLine2: text("address_line2").notNull().default(""),
  city: text("city").notNull(),
  state: text("state").notNull(),
  pincode: text("pincode").notNull(),
  createdAt,
  updatedAt,
});

/** Reference photos a customer attached. The files live in private storage; this row holds where. */
export const orderPhotos = pgTable("order_photos", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  storageKey: text("storage_key").notNull(),
  contentType: text("content_type").notNull(),
  bytes: integer("bytes").notNull(),
  createdAt,
});

/** People who can log in to Studio. */
export const staff = pgTable("staff", {
  id: uuid("id").primaryKey().defaultRandom(),
  login: text("login").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  /** owner or staff */
  role: text("role").notNull().default("staff"),
  active: boolean("active").notNull().default(true),
  createdAt,
});

/** Open Studio logins. Only a hash of the session token is stored. */
export const staffSessions = pgTable("staff_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  staffId: uuid("staff_id")
    .notNull()
    .references(() => staff.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
