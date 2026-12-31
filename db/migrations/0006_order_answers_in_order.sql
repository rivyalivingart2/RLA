ALTER TABLE "orders" ALTER COLUMN "answers" SET DEFAULT '[]'::jsonb;--> statement-breakpoint
-- Orders saved before this change kept their answers as one object, which loses the order of the questions.
-- Turn each into the new list of { question, answer }. Nothing is dropped.
UPDATE "orders" SET "answers" = COALESCE((SELECT jsonb_agg(jsonb_build_object('question', "pair"."key", 'answer', "pair"."value")) FROM jsonb_each_text("orders"."answers") AS "pair"), '[]'::jsonb) WHERE jsonb_typeof("answers") = 'object';
