-- Where a mixture comes from (2026-12-17): the plant, the part used, what it is
-- made into and what it is sold in, shown where a molecule's drawing goes, and
-- the molecules IFRA restricts in it, at the shares IFRA's annex on
-- contributions from other sources assumes. Every fact is cited. Editorial
-- tables: RLS on, no policies (deny-by-default, 0002).
--
-- ORDER: apply this BEFORE deploying the code that reads it, or every
-- material page and every list of cards fails. A material with no rows keeps
-- its review fingerprint (lib/review/fingerprint.ts), so deploying changes
-- nothing a reader sees; the seed that adds rows hides each published
-- material that gains them until `npm run db:review publish` runs for it.
CREATE TYPE "public"."origin_kind" AS ENUM('plant', 'part', 'product', 'carrier');--> statement-breakpoint
CREATE TABLE "material_constituents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"material_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"name" text NOT NULL,
	"cas_number" text NOT NULL,
	"share_pct" numeric NOT NULL,
	"source_id" uuid NOT NULL,
	"reported_max_pct" numeric,
	"reported_max_source_id" uuid,
	"smiles" text,
	"structure_source_id" uuid,
	"svg" text,
	"rdkit_version" text,
	CONSTRAINT "material_constituents_material_position_uniq" UNIQUE("material_id","position"),
	CONSTRAINT "material_constituents_material_cas_uniq" UNIQUE("material_id","cas_number"),
	CONSTRAINT "material_constituents_position_check" CHECK ("material_constituents"."position" >= 0),
	CONSTRAINT "material_constituents_share_check" CHECK ("material_constituents"."share_pct" > 0 AND "material_constituents"."share_pct" <= 100),
	CONSTRAINT "material_constituents_reported_check" CHECK (("material_constituents"."reported_max_pct" IS NULL) = ("material_constituents"."reported_max_source_id" IS NULL) AND ("material_constituents"."reported_max_pct" IS NULL OR ("material_constituents"."reported_max_pct" > "material_constituents"."share_pct" AND "material_constituents"."reported_max_pct" <= 100))),
	CONSTRAINT "material_constituents_structure_check" CHECK (("material_constituents"."smiles" IS NULL) = ("material_constituents"."structure_source_id" IS NULL) AND ("material_constituents"."smiles" IS NULL) = ("material_constituents"."svg" IS NULL) AND ("material_constituents"."svg" IS NULL) = ("material_constituents"."rdkit_version" IS NULL)),
	CONSTRAINT "material_constituents_svg_check" CHECK ("material_constituents"."svg" LIKE '<svg %' AND "material_constituents"."svg" LIKE '%</svg>')
);
--> statement-breakpoint
ALTER TABLE "material_constituents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "material_origin_steps" (
	"material_id" uuid NOT NULL,
	"kind" "origin_kind" NOT NULL,
	"value" text NOT NULL,
	"source_id" uuid NOT NULL,
	CONSTRAINT "material_origin_steps_pk" PRIMARY KEY("material_id","kind"),
	CONSTRAINT "material_origin_steps_value_check" CHECK (char_length("material_origin_steps"."value") BETWEEN 1 AND 40)
);
--> statement-breakpoint
ALTER TABLE "material_origin_steps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "material_constituents" ADD CONSTRAINT "material_constituents_material_id_materials_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."materials"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_constituents" ADD CONSTRAINT "material_constituents_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_constituents" ADD CONSTRAINT "material_constituents_reported_max_source_id_sources_id_fk" FOREIGN KEY ("reported_max_source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_constituents" ADD CONSTRAINT "material_constituents_structure_source_id_sources_id_fk" FOREIGN KEY ("structure_source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_origin_steps" ADD CONSTRAINT "material_origin_steps_material_id_materials_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."materials"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_origin_steps" ADD CONSTRAINT "material_origin_steps_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;
