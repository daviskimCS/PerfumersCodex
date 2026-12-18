-- The order of a material's families (2026-12-17): `position` is the family's
-- index in the `families` list of the material's data file, so a page leads
-- with the family the file lists first instead of the alphabetically first.
--
-- ORDER: apply this BEFORE deploying the code that reads it, or every
-- material page and every list of cards fails. Existing rows all get 0, and
-- ties read by name, so applying and deploying change nothing a reader sees.
-- The next seed writes the real positions; each published material whose
-- first family is not its alphabetically first then changes its review
-- fingerprint and stays hidden until `npm run db:review publish` runs for it.
--
-- The default stays: a seed run from a checkout older than this migration
-- inserts no position, and must keep working.
ALTER TABLE "material_families" ADD COLUMN "position" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "material_families" ADD CONSTRAINT "material_families_position_check" CHECK ("material_families"."position" >= 0);