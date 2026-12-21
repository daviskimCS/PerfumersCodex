CREATE TABLE "odor_word_definitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"word" text NOT NULL,
	"position" smallint NOT NULL,
	"term" text NOT NULL,
	"quote" text NOT NULL,
	"attribution" text NOT NULL,
	"credit" text,
	"source_id" uuid NOT NULL,
	"reviewed_hash" text,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "odor_word_definitions_word_source_uniq" UNIQUE("word","source_id"),
	CONSTRAINT "odor_word_definitions_word_check" CHECK ("odor_word_definitions"."word" = lower("odor_word_definitions"."word")),
	CONSTRAINT "odor_word_definitions_position_check" CHECK ("odor_word_definitions"."position" >= 0),
	CONSTRAINT "odor_word_definitions_review_check" CHECK (("odor_word_definitions"."reviewed_hash" IS NULL) = ("odor_word_definitions"."reviewed_at" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "odor_word_definitions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "odor_word_definitions" ADD CONSTRAINT "odor_word_definitions_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;