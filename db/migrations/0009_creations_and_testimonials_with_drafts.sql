-- Creations and testimonials get what pages and articles have: a waiting draft, a count of saves and the day they were first published.
ALTER TABLE "creations" ADD COLUMN "draft" jsonb;--> statement-breakpoint
ALTER TABLE "creations" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "creations" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "testimonials" ADD COLUMN "draft" jsonb;--> statement-breakpoint
ALTER TABLE "testimonials" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "testimonials" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
-- No screen could write to these tables until now. Should one of them hold something public all the same, the day it was last changed is the nearest that is known. Nothing else is changed.
UPDATE "creations" SET "published_at" = "updated_at" WHERE "status" = 'published';--> statement-breakpoint
UPDATE "testimonials" SET "published_at" = "updated_at" WHERE "status" = 'published';
