-- Cited odour descriptors (2026-12-13). What published sources say a
-- material smells like, in their own words: one row per source line, quoted
-- exactly and cited, shown under the maker's olfactive description and apart
-- from it ("What sources say"). Never the maker's description
-- (material_descriptions) and never model output (odor_predictions).
-- Editorial table: RLS on, no policies (deny-by-default, 0002).
--
-- ORDER: apply this BEFORE deploying the code that reads it, or every
-- material page fails. A material with no rows keeps its review fingerprint
-- (lib/review/fingerprint.ts), so deploying changes nothing a reader sees;
-- the seed that adds rows hides each published material that gains them
-- until `npm run db:review publish` runs for it again.
CREATE TABLE "material_cited_odors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"material_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"attribution" text NOT NULL,
	"quote" text NOT NULL,
	"descriptors" text[] NOT NULL,
	"context" text,
	"source_id" uuid NOT NULL,
	CONSTRAINT "material_cited_odors_material_position_uniq" UNIQUE("material_id","position"),
	CONSTRAINT "material_cited_odors_material_source_quote_uniq" UNIQUE("material_id","source_id","quote"),
	CONSTRAINT "material_cited_odors_descriptors_check" CHECK (cardinality("material_cited_odors"."descriptors") > 0),
	CONSTRAINT "material_cited_odors_position_check" CHECK ("material_cited_odors"."position" >= 0)
);
--> statement-breakpoint
ALTER TABLE "material_cited_odors" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "material_cited_odors" ADD CONSTRAINT "material_cited_odors_material_id_materials_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."materials"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_cited_odors" ADD CONSTRAINT "material_cited_odors_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;