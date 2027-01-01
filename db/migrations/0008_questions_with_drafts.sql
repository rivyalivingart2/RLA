-- Questions get what pages and articles have: a waiting draft, a count of saves and the day they were first published.
ALTER TABLE "faqs" ADD COLUMN "draft" jsonb;--> statement-breakpoint
ALTER TABLE "faqs" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "faqs" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
-- For a question that is public already, the day it was last changed is the nearest that is known. Nothing else is changed.
UPDATE "faqs" SET "published_at" = "updated_at" WHERE "status" = 'published';
