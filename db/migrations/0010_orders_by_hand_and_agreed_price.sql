-- Room for orders added by hand, for the price agreed with the customer, and for what a line of the history is about. All four start empty, and no row is changed.
ALTER TABLE "order_events" ADD COLUMN "details" jsonb;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "agreed_price_inr" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "channel" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "consent_note" text;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_channel_check" CHECK ("orders"."channel" is null or "orders"."channel" in ('whatsapp', 'phone', 'visit', 'instagram', 'other'));--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_agreed_price_check" CHECK ("orders"."agreed_price_inr" is null or "orders"."agreed_price_inr" > 0);