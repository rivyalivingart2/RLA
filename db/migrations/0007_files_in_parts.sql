-- Large uploads are kept in parts. Files saved before this change stay as they are, whole in "data": for them "chunks" is 0. Nothing is moved.
CREATE TABLE "stored_file_chunks" (
	"file_key" text NOT NULL,
	"position" integer NOT NULL,
	"data" "bytea" NOT NULL,
	CONSTRAINT "stored_file_chunks_file_key_position_pk" PRIMARY KEY("file_key","position")
);
--> statement-breakpoint
ALTER TABLE "stored_files" ADD COLUMN "chunks" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "stored_file_chunks" ADD CONSTRAINT "stored_file_chunks_file_key_stored_files_key_fk" FOREIGN KEY ("file_key") REFERENCES "public"."stored_files"("key") ON DELETE cascade ON UPDATE cascade;