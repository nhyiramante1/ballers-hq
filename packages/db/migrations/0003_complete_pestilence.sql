ALTER TABLE "match_players" ADD COLUMN "lineup_position" text;--> statement-breakpoint
ALTER TABLE "match_players" ADD COLUMN "lineup_ordinal" integer;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "lineup_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "lineup_generated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "lineup_updated_at" timestamp with time zone;--> statement-breakpoint
-- `team` predated saved formations and may contain partial demo assignments. A team without
-- a discrete slot is no longer valid, so clear those unused proposals before adding the
-- completeness constraint.
UPDATE "match_players" SET "team" = NULL WHERE "team" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "match_players_lineup_slot_idx" ON "match_players" USING btree ("match_id","team","lineup_position","lineup_ordinal");--> statement-breakpoint
ALTER TABLE "match_players" ADD CONSTRAINT "match_players_lineup_slot_complete" CHECK (("match_players"."team" is null and "match_players"."lineup_position" is null and "match_players"."lineup_ordinal" is null) or ("match_players"."team" is not null and "match_players"."lineup_position" is not null and "match_players"."lineup_ordinal" > 0));
