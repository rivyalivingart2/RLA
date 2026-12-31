-- Written by hand: check that 0001 moved everything before the old columns are removed.
-- If any check fails, this whole file is undone and nothing is removed.
DO $$
BEGIN
	IF EXISTS (SELECT 1 FROM "products" WHERE "category_id" IS NULL) THEN
		RAISE EXCEPTION 'A product has no category. No column was removed.';
	END IF;
	IF EXISTS (
		SELECT 1 FROM "products" p
		CROSS JOIN LATERAL (
			SELECT p."image" AS src
			UNION ALL SELECT p."scene" WHERE p."scene" IS NOT NULL
			UNION ALL SELECT g.item->>'src' FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p."gallery") = 'array' THEN p."gallery" ELSE '[]'::jsonb END) AS g(item)
		) old
		WHERE COALESCE(old.src, '') <> '' AND NOT EXISTS (
			SELECT 1 FROM "product_images" i JOIN "media" m ON m."id" = i."media_id"
			WHERE i."product_id" = p."id" AND m."url" = old.src
		)
	) THEN
		RAISE EXCEPTION 'A product picture was not moved to product_images. No column was removed.';
	END IF;
	IF EXISTS (
		SELECT 1 FROM "products" p
		CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(p."fields") = 'array' THEN p."fields" ELSE '[]'::jsonb END) AS f(item)
		WHERE COALESCE(f.item->>'id', '') <> '' AND COALESCE(f.item->>'label', '') <> '' AND NOT EXISTS (
			SELECT 1 FROM "product_fields" pf WHERE pf."product_id" = p."id" AND pf."key" = f.item->>'id'
		)
	) THEN
		RAISE EXCEPTION 'An order-form question was not moved to product_fields. No column was removed.';
	END IF;
END $$;--> statement-breakpoint
ALTER TABLE "products" ALTER COLUMN "category_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "category";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "tier";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "image";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "scene";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "gallery";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "fields";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "visible";