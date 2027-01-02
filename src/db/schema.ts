/**
 * Tables of this website's own database (Neon project `rla-website`).
 *
 * This project shares nothing with the RivyaLivingArt2.0 project: no tables,
 * no connection, no file storage.
 *
 * After changing this file run `npm run db:generate`, read the SQL it writes
 * to db/migrations, and add any data-moving statements by hand.
 * `npm run db:setup` (part of `npm run build`) applies the migrations.
 *
 * Conventions
 * - Text a visitor reads is stored per language as `{ en, hi, gu }` (LocalizedText).
 * - Fixed lists (statuses, roles) are text columns with a CHECK constraint;
 *   the allowed values are exported from this file.
 * - Records edited in Studio that have "draft, preview, publish" keep unpublished
 *   edits in `draft` and count saves in `version`, so a second editor is
 *   warned instead of overwriting.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/** Text in each site language. English is always present; the others fall back to it. */
export type LocalizedText = { en: string; hi?: string; gu?: string };

/** One choice of a "select" question on an order form. `value` is what is saved with the order. */
export type FieldOption = { value: string; label: LocalizedText };

/** Show a question only when another answer has this value. */
export type FieldCondition = { field: string; value: string };
/** One question of an order form with the customer's answer, both in English. */
export type OrderAnswer = { question: string; answer: string };

export const productStatuses = ["draft", "published", "hidden"] as const;
export const contentStatuses = ["draft", "published", "hidden"] as const;
export const orderStatuses = ["new", "confirmed", "making", "shipped", "delivered", "cancelled"] as const;
export const reviewStatuses = ["pending", "approved", "hidden"] as const;
export const staffRoles = ["owner", "staff"] as const;
export const fieldTypes = ["text", "select", "number"] as const;
/** How an order that was added by hand came to the studio. */
export const orderChannels = ["whatsapp", "phone", "visit", "instagram", "other"] as const;
/** What needs the customer's recorded approval before work begins (section 6 of the plan). */
export const approvalItems = ["design", "size", "spelling", "colours", "price", "startDate"] as const;
/** How the customer gave an approval. */
export const approvalWays = ["whatsapp", "phone", "inPerson"] as const;

export type ProductStatus = (typeof productStatuses)[number];
export type ContentStatus = (typeof contentStatuses)[number];
export type OrderStatus = (typeof orderStatuses)[number];
export type ReviewStatus = (typeof reviewStatuses)[number];
export type StaffRole = (typeof staffRoles)[number];
export type FieldType = (typeof fieldTypes)[number];
export type OrderChannel = (typeof orderChannels)[number];
export type ApprovalItem = (typeof approvalItems)[number];
export type ApprovalWay = (typeof approvalWays)[number];

/**
 * What a line of an order's history is about, where its type alone does not
 * say it. Nothing here names the customer. Prices are whole rupees for the
 * whole order; `on` and `startOn` are YYYY-MM-DD.
 */
export type OrderEventDetails =
  /**
   * `priceInr` is the agreed price the customer said yes to, or null for the
   * price the website showed: only when the price is among the items.
   * `startOn` is the day on which the work is to begin: only with the start
   * date, and only when the day was written down.
   */
  | { kind: "approved"; items: ApprovalItem[]; how: ApprovalWay; on: string; priceInr?: number | null; startOn?: string }
  /** An approval that no longer holds. */
  | { kind: "reopened"; items: ApprovalItem[] }
  | { kind: "price"; from: number | null; to: number | null }
  | { kind: "hold"; set: boolean }
  | { kind: "address" }
  | { kind: "photos"; deleted: number };

/** `'a', 'b', 'c'` for a CHECK constraint. Values come from the lists above, never from a visitor. */
const oneOf = (values: readonly string[]) => sql.raw(values.map((value) => `'${value}'`).join(", "));

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const localized = (name: string) => jsonb(name).$type<LocalizedText>();

/** Raw bytes. Neon's HTTP driver returns bytea as a `\x…` hex string. */
const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array | string }>({
  dataType: () => "bytea",
  fromDriver: (value) =>
    typeof value === "string" ? Buffer.from(value.replace(/^\\x/, ""), "hex") : Buffer.from(value),
});

/* -------------------------------------------------------------------------- */
/* Staff and logins                                                            */
/* -------------------------------------------------------------------------- */

/** People who can log in to Studio. New accounts start as staff. */
export const staff = pgTable(
  "staff",
  {
    id: id(),
    login: text("login").notNull().unique(),
    name: text("name").notNull(),
    /** argon2id hash. The password itself is never stored. */
    passwordHash: text("password_hash").notNull(),
    role: text("role").$type<StaffRole>().notNull().default("staff"),
    active: boolean("active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [check("staff_role_check", sql`${table.role} in (${oneOf(staffRoles)})`)],
);

/** Open Studio logins. Only a hash of the session token is stored. */
export const staffSessions = pgTable(
  "staff_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    /** 8 hours after login at the latest. */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Moved forward on each request; 30 minutes without one ends the session. */
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (table) => [index("staff_sessions_staff_idx").on(table.staffId)],
);

/** Every Studio login try, for the limit of 10 per login per 15 minutes. */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: id(),
    login: text("login").notNull(),
    /** Hash of the visitor's address, never the address itself. */
    visitorHash: text("visitor_hash").notNull(),
    success: boolean("success").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("login_attempts_login_idx").on(table.login, table.createdAt)],
);

/** Requests for a Studio account or a password reset, handled by the owner. */
export const staffRequests = pgTable(
  "staff_requests",
  {
    id: id(),
    kind: text("kind").$type<"account" | "password_reset">().notNull(),
    login: text("login").notNull(),
    name: text("name").notNull().default(""),
    staffId: uuid("staff_id").references(() => staff.id, { onDelete: "cascade" }),
    status: text("status").$type<"pending" | "approved" | "rejected" | "used">().notNull().default("pending"),
    /** Hash of the one-time link sent once the owner approves. Works once, for 30 minutes. */
    tokenHash: text("token_hash").unique(),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
    usedAt: timestamp("used_at", { withTimezone: true }),
    handledBy: uuid("handled_by").references(() => staff.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [
    check("staff_requests_kind_check", sql`${table.kind} in ('account', 'password_reset')`),
    check("staff_requests_status_check", sql`${table.status} in ('pending', 'approved', 'rejected', 'used')`),
  ],
);

/** Counts order and review attempts per visitor, per time window. */
export const rateLimits = pgTable(
  "rate_limits",
  {
    /** What is limited and for whom, for example `order:<visitor hash>`. */
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.key, table.windowStart] })],
);

/* -------------------------------------------------------------------------- */
/* Files, images and videos                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Private files themselves: customers' reference photos and Studio uploads.
 * Kept in this database so they do not depend on the host. Read and written
 * only through src/lib/storage.
 */
export const storedFiles = pgTable("stored_files", {
  /** Random path-like name, for example `orders/<order id>/<random>.webp`. */
  key: text("key").primaryKey(),
  contentType: text("content_type").notNull(),
  /** The size of the whole file. While its parts are still arriving, the size it will have. */
  bytes: integer("bytes").notNull(),
  /** The file itself when `chunks` is 0. Empty for a file kept in parts. */
  data: bytea("data").notNull(),
  /** How many parts a large file is kept in (stored_file_chunks). 0 when it is small and all in `data`. */
  chunks: integer("chunks").notNull().default(0),
  createdAt: createdAt(),
});

/** The parts of a large file, such as a video. All are of the same size except the last. */
export const storedFileChunks = pgTable(
  "stored_file_chunks",
  {
    fileKey: text("file_key")
      .notNull()
      .references(() => storedFiles.key, { onDelete: "cascade", onUpdate: "cascade" }),
    /** Counted from 0. */
    position: integer("position").notNull(),
    data: bytea("data").notNull(),
  },
  (table) => [primaryKey({ columns: [table.fileKey, table.position] })],
);

/** Every image and video the site shows. */
export const media = pgTable(
  "media",
  {
    id: id(),
    kind: text("kind").$type<"image" | "video">().notNull().default("image"),
    /** A path under public/ (such as /media/name.webp) for files kept in the repository. */
    url: text("url").unique(),
    /** Or the key of a Studio upload in stored_files. Exactly one of url and storageKey is set. */
    storageKey: text("storage_key")
      .unique()
      .references(() => storedFiles.key, { onDelete: "restrict" }),
    /** Describes the picture for people who cannot see it. Required. */
    alt: localized("alt").notNull(),
    caption: localized("caption"),
    /** True for a design visualization, which must always be captioned as one. False for a real photograph. */
    visualization: boolean("visualization").notNull().default(false),
    contentType: text("content_type").notNull(),
    width: integer("width"),
    height: integer("height"),
    bytes: integer("bytes"),
    /** The point that must stay in view when the picture is cropped, in percent. */
    focalX: integer("focal_x").notNull().default(50),
    focalY: integer("focal_y").notNull().default(50),
    /** Resized copies of an upload: [{ width, storageKey }]. */
    variants: jsonb("variants").$type<{ width: number; storageKey: string }[]>().notNull().default([]),
    createdBy: uuid("created_by").references(() => staff.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [
    check("media_kind_check", sql`${table.kind} in ('image', 'video')`),
    check("media_source_check", sql`(${table.url} is null) <> (${table.storageKey} is null)`),
  ],
);

/* -------------------------------------------------------------------------- */
/* Catalogue                                                                   */
/* -------------------------------------------------------------------------- */

/** The three collections: Furniture and spatial art, Memory art, Personal art and gifts. */
export const collections = pgTable("collections", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: localized("name").notNull(),
  description: localized("description"),
  imageId: uuid("image_id").references(() => media.id, { onDelete: "set null" }),
  visible: boolean("visible").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Shop categories inside a collection, such as Tables or Flower preservation. */
export const categories = pgTable(
  "categories",
  {
    id: id(),
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "restrict" }),
    slug: text("slug").notNull().unique(),
    name: localized("name").notNull(),
    visible: boolean("visible").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("categories_collection_idx").on(table.collectionId)],
);

/** One row per product. */
export const products = pgTable(
  "products",
  {
    /** The product's reference, such as DP001. Shown to staff and searchable in the shop. */
    id: text("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    name: localized("name").notNull(),
    subtitle: localized("subtitle").notNull(),
    story: localized("story").notNull(),
    material: localized("material").notNull(),
    dimensions: localized("dimensions").notNull(),
    /** Whole rupees. Empty means "Price on request". */
    priceInr: integer("price_inr"),
    /** Usual days from confirmed order to dispatch. Empty when it is agreed per order. */
    deliveryDays: integer("delivery_days"),
    status: text("status").$type<ProductStatus>().notNull().default("draft"),
    featured: boolean("featured").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    /** Edits saved in Studio but not yet published. */
    draft: jsonb("draft"),
    version: integer("version").notNull().default(1),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check("products_status_check", sql`${table.status} in (${oneOf(productStatuses)})`),
    check("products_price_check", sql`${table.priceInr} is null or ${table.priceInr} > 0`),
    index("products_category_idx").on(table.categoryId),
    index("products_listing_idx").on(table.status, table.sortOrder),
  ],
);

/** Sizes and options of a product, each with its own price. */
export const productVariants = pgTable(
  "product_variants",
  {
    id: id(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: localized("name").notNull(),
    /** Whole rupees. Empty means "Price on request". */
    priceInr: integer("price_inr"),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check("product_variants_price_check", sql`${table.priceInr} is null or ${table.priceInr} > 0`),
    index("product_variants_product_idx").on(table.productId, table.sortOrder),
  ],
);

/** A product's pictures, in the order they are shown. The first is the main picture. */
export const productImages = pgTable(
  "product_images",
  {
    id: id(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => media.id, { onDelete: "restrict" }),
    /** `scene` marks the wide picture of the piece in a room. */
    role: text("role").$type<"gallery" | "scene">().notNull().default("gallery"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    check("product_images_role_check", sql`${table.role} in ('gallery', 'scene')`),
    uniqueIndex("product_images_unique").on(table.productId, table.mediaId),
    index("product_images_product_idx").on(table.productId, table.sortOrder),
  ],
);

/** The customization questions on a product's order form. */
export const productFields = pgTable(
  "product_fields",
  {
    id: id(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** Short name used in saved answers and in `visibleWhen`, such as `colour`. */
    key: text("key").notNull(),
    type: text("type").$type<FieldType>().notNull().default("text"),
    label: localized("label").notNull(),
    hint: localized("hint"),
    /** Choices of a select question. */
    options: jsonb("options").$type<FieldOption[]>().notNull().default([]),
    required: boolean("required").notNull().default(false),
    /** Longest text answer. Empty means the site-wide limit of 240 characters. */
    maxLength: integer("max_length"),
    /** Smallest and largest number answer. */
    min: integer("min"),
    max: integer("max"),
    visibleWhen: jsonb("visible_when").$type<FieldCondition>(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    check("product_fields_type_check", sql`${table.type} in (${oneOf(fieldTypes)})`),
    uniqueIndex("product_fields_unique").on(table.productId, table.key),
    index("product_fields_product_idx").on(table.productId, table.sortOrder),
  ],
);

/* -------------------------------------------------------------------------- */
/* Orders                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * One row per customer order. Product and variant name and price are copied
 * in, so later product edits do not change old orders. The customer's own
 * brief (answers, customization) is never edited; changes go in order_notes.
 */
export const orders = pgTable(
  "orders",
  {
    id: id(),
    /** The order ID: a short random code shown to the customer and used in links. */
    orderCode: text("order_code").notNull().unique(),
    status: text("status").$type<OrderStatus>().notNull().default("new"),
    /** `website` for the order forms, `manual` for an order the owner types in. */
    source: text("source").$type<"website" | "manual">().notNull().default("website"),
    /** Empty for a custom order, and after a product is deleted. */
    productId: text("product_id").references(() => products.id, { onDelete: "set null" }),
    productName: text("product_name").notNull(),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    variantName: text("variant_name"),
    /** Whole rupees for one piece, as the website showed it when the order came in. Never changed afterwards. Empty means the price was still to be confirmed. */
    priceInr: integer("price_inr"),
    /** Whole rupees for the whole order, all pieces together, as agreed with the customer and written down in Studio. Empty until then. */
    agreedPriceInr: integer("agreed_price_inr"),
    quantity: integer("quantity").notNull().default(1),
    /** Answers to the product's own questions, in the order they were asked. */
    answers: jsonb("answers").$type<OrderAnswer[]>().notNull().default([]),
    /** The customer's own notes about what they want. */
    customization: text("customization").notNull().default(""),
    neededBy: date("needed_by"),
    customerName: text("customer_name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    addressLine1: text("address_line1").notNull(),
    addressLine2: text("address_line2").notNull().default(""),
    city: text("city").notNull(),
    state: text("state").notNull(),
    pincode: text("pincode").notNull(),
    /** When the customer ticked the consent box. Website orders are not saved without it. Empty for an order added by hand. */
    consentAt: timestamp("consent_at", { withTimezone: true }),
    /** Only for an order added by hand: how it came, and how the customer agreed to their details being kept. */
    channel: text("channel").$type<OrderChannel>(),
    consentNote: text("consent_note"),
    /** Language the customer ordered in. */
    locale: text("locale").notNull().default("en"),
    assignedTo: uuid("assigned_to").references(() => staff.id, { onDelete: "set null" }),
    /** Set when the order is delivered or cancelled; the privacy deletion periods count from here. */
    closedAt: timestamp("closed_at", { withTimezone: true }),
    /** A recorded reason to keep the order's data past its deletion date. */
    holdReason: text("hold_reason"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check("orders_status_check", sql`${table.status} in (${oneOf(orderStatuses)})`),
    check("orders_source_check", sql`${table.source} in ('website', 'manual')`),
    check("orders_quantity_check", sql`${table.quantity} between 1 and 500`),
    check("orders_channel_check", sql`${table.channel} is null or ${table.channel} in (${oneOf(orderChannels)})`),
    check("orders_agreed_price_check", sql`${table.agreedPriceInr} is null or ${table.agreedPriceInr} > 0`),
    index("orders_status_idx").on(table.status, table.createdAt),
    index("orders_assigned_idx").on(table.assignedTo),
  ],
);

/** Reference photos a customer attached (up to 3). The files are private; this row holds where. */
export const orderPhotos = pgTable(
  "order_photos",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    /** Key of the file in private storage (src/lib/storage). */
    storageKey: text("storage_key").notNull(),
    contentType: text("content_type").notNull(),
    bytes: integer("bytes").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("order_photos_order_idx").on(table.orderId)],
);

/** Staff notes and follow-up dates on an order. */
export const orderNotes = pgTable(
  "order_notes",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id").references(() => staff.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    followUpOn: date("follow_up_on"),
    followUpDoneAt: timestamp("follow_up_done_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    index("order_notes_order_idx").on(table.orderId, table.createdAt),
    index("order_notes_follow_up_idx").on(table.followUpOn),
  ],
);

/**
 * History of an order: status changes, assignment, and the customer's recorded
 * approval of design, size, spelling, colours, price and start date. A line of
 * the type `data` is about the order's own data: the agreed price, a hold, a
 * completed address, deleted photos. Cancelling an order or moving it back
 * needs a written reason.
 */
export const orderEvents = pgTable(
  "order_events",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    type: text("type").$type<"status" | "assignment" | "approval" | "data">().notNull(),
    fromStatus: text("from_status").$type<OrderStatus>(),
    toStatus: text("to_status").$type<OrderStatus>(),
    reason: text("reason"),
    details: jsonb("details").$type<OrderEventDetails>(),
    staffId: uuid("staff_id").references(() => staff.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [
    check("order_events_type_check", sql`${table.type} in ('status', 'assignment', 'approval', 'data')`),
    index("order_events_order_idx").on(table.orderId, table.createdAt),
  ],
);

/* -------------------------------------------------------------------------- */
/* Content managed in Studio. All of it starts empty; nothing here is invented. */
/* -------------------------------------------------------------------------- */

/** Product reviews. A visitor's review is `pending` and shown only after staff approve it. */
export const reviews = pgTable(
  "reviews",
  {
    id: id(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
    body: text("body").notNull(),
    authorName: text("author_name").notNull(),
    /** Key of the reviewer's photo in private storage; it becomes public only on approval. */
    photoKey: text("photo_key"),
    status: text("status").$type<ReviewStatus>().notNull().default("pending"),
    /** Where the review came from: the website form, or one staff copied in from WhatsApp or Instagram. */
    source: text("source").notNull().default("website"),
    locale: text("locale").notNull().default("en"),
    approvedBy: uuid("approved_by").references(() => staff.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    check("reviews_rating_check", sql`${table.rating} between 1 and 5`),
    check("reviews_status_check", sql`${table.status} in (${oneOf(reviewStatuses)})`),
    index("reviews_product_idx").on(table.productId, table.status),
  ],
);

/** Testimonials. One is published only with its source, the customer's permission and an approval date. */
export const testimonials = pgTable(
  "testimonials",
  {
    id: id(),
    quote: localized("quote").notNull(),
    authorName: text("author_name").notNull(),
    /** For example the city or the occasion. */
    authorDetail: localized("author_detail"),
    rating: integer("rating"),
    photoId: uuid("photo_id").references(() => media.id, { onDelete: "set null" }),
    /** Where the words come from. Empty while it is not written yet, and so is `permission`. */
    source: text("source").notNull(),
    /** How and when the customer agreed to be quoted. */
    permission: text("permission").notNull(),
    approvedOn: date("approved_on"),
    status: text("status").$type<ContentStatus>().notNull().default("draft"),
    /** Smaller comes first, and 0 until the owner moves it: what is new stands above what was moved. */
    sortOrder: integer("sort_order").notNull().default(0),
    draft: jsonb("draft"),
    version: integer("version").notNull().default(1),
    /** When it was first published. Kept when it is hidden. */
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check("testimonials_rating_check", sql`${table.rating} is null or ${table.rating} between 1 and 5`),
    check("testimonials_status_check", sql`${table.status} in (${oneOf(contentStatuses)})`),
  ],
);

/** Newly finished pieces, shown with real photographs. */
export const creations = pgTable(
  "creations",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    title: localized("title").notNull(),
    story: localized("story"),
    /** The design the piece was made from, if any. */
    productId: text("product_id").references(() => products.id, { onDelete: "set null" }),
    completedOn: date("completed_on"),
    /** Where the photographs and the story come from, and how and when the customer agreed to have them shown. All three are needed before publishing. */
    source: text("source"),
    permission: text("permission"),
    approvedOn: date("approved_on"),
    status: text("status").$type<ContentStatus>().notNull().default("draft"),
    featured: boolean("featured").notNull().default(false),
    /** Smaller comes first, and 0 until the owner moves it: what is new stands above what was moved. */
    sortOrder: integer("sort_order").notNull().default(0),
    draft: jsonb("draft"),
    version: integer("version").notNull().default(1),
    /** When it was first published. Kept when it is hidden, so it stays known that visitors may have its address. */
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [check("creations_status_check", sql`${table.status} in (${oneOf(contentStatuses)})`)],
);

/** The published pictures and films of a creation, in order: the first has the place 0. None of them is a design visualization. Those of a draft wait in `creations.draft`. */
export const creationImages = pgTable(
  "creation_images",
  {
    id: id(),
    creationId: uuid("creation_id")
      .notNull()
      .references(() => creations.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => media.id, { onDelete: "restrict" }),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    uniqueIndex("creation_images_unique").on(table.creationId, table.mediaId),
    index("creation_images_creation_idx").on(table.creationId, table.sortOrder),
  ],
);

/** Journal articles. `body` holds the editor's document for each language. */
export const blogPosts = pgTable(
  "blog_posts",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    title: localized("title").notNull(),
    excerpt: localized("excerpt"),
    body: jsonb("body").$type<Partial<Record<"en" | "hi" | "gu", unknown>>>().notNull().default({}),
    topics: jsonb("topics").$type<string[]>().notNull().default([]),
    coverId: uuid("cover_id").references(() => media.id, { onDelete: "set null" }),
    authorId: uuid("author_id").references(() => staff.id, { onDelete: "set null" }),
    status: text("status").$type<ContentStatus>().notNull().default("draft"),
    draft: jsonb("draft"),
    version: integer("version").notNull().default(1),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check("blog_posts_status_check", sql`${table.status} in (${oneOf(contentStatuses)})`),
    index("blog_posts_listing_idx").on(table.status, table.publishedAt),
  ],
);

/** Questions and answers, each with its own page. An answer written in Studio needs a source or a linked policy. */
export const faqs = pgTable(
  "faqs",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    question: localized("question").notNull(),
    answer: localized("answer").notNull(),
    topic: text("topic"),
    source: text("source"),
    /** Slug of the policy page the answer rests on. */
    policySlug: text("policy_slug"),
    status: text("status").$type<ContentStatus>().notNull().default("draft"),
    sortOrder: integer("sort_order").notNull().default(0),
    draft: jsonb("draft"),
    version: integer("version").notNull().default(1),
    /** When it was first published. Kept when it is hidden, so it stays known that visitors may have its address. */
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [check("faqs_status_check", sql`${table.status} in (${oneOf(contentStatuses)})`)],
);

/** Links of Instagram posts and reels to embed. `url` is always written the same way (src/features/instagram/rules.ts), so none is kept twice. */
export const instagramPosts = pgTable(
  "instagram_posts",
  {
    id: id(),
    url: text("url").notNull().unique(),
    kind: text("kind").$type<"post" | "reel">().notNull().default("post"),
    visible: boolean("visible").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [check("instagram_posts_kind_check", sql`${table.kind} in ('post', 'reel')`)],
);

/** Information pages (Our story, Process, Materials and care) and the policy pages. */
export const pages = pgTable(
  "pages",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    kind: text("kind").$type<"info" | "policy">().notNull().default("info"),
    title: localized("title").notNull(),
    body: jsonb("body").$type<Partial<Record<"en" | "hi" | "gu", unknown>>>().notNull().default({}),
    /** The date a policy applies from, shown on the page. */
    effectiveOn: date("effective_on"),
    status: text("status").$type<ContentStatus>().notNull().default("draft"),
    draft: jsonb("draft"),
    version: integer("version").notNull().default(1),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check("pages_kind_check", sql`${table.kind} in ('info', 'policy')`),
    check("pages_status_check", sql`${table.status} in (${oneOf(contentStatuses)})`),
  ],
);

/** Editable blocks of the home page, in order. */
export const homeSections = pgTable("home_sections", {
  id: id(),
  /** Which section this is, such as `hero` or `custom` (src/features/home/sections.ts). */
  key: text("key").notNull().unique(),
  /** The published words and pictures. Empty while the section reads as in the site's own texts. */
  content: jsonb("content").notNull().default({}),
  visible: boolean("visible").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  draft: jsonb("draft"),
  version: integer("version").notNull().default(1),
  updatedAt: updatedAt(),
});

/** Old addresses and where they lead now. */
export const redirects = pgTable("redirects", {
  id: id(),
  fromPath: text("from_path").notNull().unique(),
  toPath: text("to_path").notNull(),
  /** True only for an address that never comes back: a browser keeps a permanent redirect for good. Studio writes false (`leadOn`). */
  permanent: boolean("permanent").notNull().default(true),
  createdAt: createdAt(),
});

/**
 * Edit history of everything that has a draft. Studio shows the latest 20. It
 * also keeps the last text of a deleted question. A deleted creation or
 * testimonial keeps nothing here: the customer took the permission back.
 */
export const revisions = pgTable(
  "revisions",
  {
    id: id(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    /** The record as it was published at that moment. */
    snapshot: jsonb("snapshot").notNull(),
    staffId: uuid("staff_id").references(() => staff.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [index("revisions_entity_idx").on(table.entityType, table.entityId, table.createdAt)],
);

/** Who changed what, and when. */
export const activityLog = pgTable(
  "activity_log",
  {
    id: id(),
    staffId: uuid("staff_id").references(() => staff.id, { onDelete: "set null" }),
    /** Copied in, so the log still reads correctly after an account is removed. */
    staffName: text("staff_name").notNull(),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    summary: text("summary").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("activity_log_time_idx").on(table.createdAt)],
);

/** Single row (id 1) with the shop's contact details, edited in Studio. */
export const siteSettings = pgTable("site_settings", {
  id: integer("id").primaryKey(),
  whatsapp: text("whatsapp"),
  phone: text("phone"),
  email: text("email"),
  /** The link that opens the studio's place in Google Maps. */
  mapUrl: text("map_url"),
  /** The address or plus code the contact page's map is drawn for. */
  mapPlace: text("map_place"),
  /** The postal address printed on the contact page. */
  address: text("address"),
  /** When the studio can be visited, as visitors read it. */
  hours: localized("hours"),
  /** How soon a message is usually answered, as visitors read it. */
  replyTime: localized("reply_time"),
  /** { instagram, facebook, youtube, pinterest }: full links. */
  social: jsonb("social").$type<Record<string, string>>().notNull().default({}),
  /** The bar above the header. Hidden unless `announcementActive` is true. */
  announcement: localized("announcement"),
  announcementLink: text("announcement_link"),
  announcementActive: boolean("announcement_active").notNull().default(false),
  updatedAt: updatedAt(),
});
