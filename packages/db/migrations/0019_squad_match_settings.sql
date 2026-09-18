-- Item 10: owner authorization at origin/main 29828c7, feature-line/disposable PGlite only.
-- Existing match decisions and assignments are not backfilled or reinterpreted.
ALTER TABLE "matches" ADD COLUMN "home_min_players" integer;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "away_min_players" integer;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "home_shares_lineup" boolean;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "away_shares_lineup" boolean;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "squad_settings_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "home_lineup_source" text;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "away_lineup_source" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "lineup_view_mode" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "lineup_view_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_squad_settings_shape" CHECK (
      ("matches"."home_min_players" is null and "matches"."away_min_players" is null and
       "matches"."home_shares_lineup" is null and "matches"."away_shares_lineup" is null and
       "matches"."home_lineup_source" is null and "matches"."away_lineup_source" is null) or
      ("matches"."away_squad_id" is not null and "matches"."home_min_players" is not null and
       "matches"."home_min_players" between 2 and 30 and
       "matches"."home_shares_lineup" is not null and "matches"."away_shares_lineup" is not null and
       (("matches"."away_squad_accepted_at" is null and "matches"."away_min_players" is null) or
        ("matches"."away_squad_accepted_at" is not null and "matches"."away_min_players" is not null and
         "matches"."away_min_players" between 2 and 30)))
    );--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_squad_settings_revision_valid" CHECK ("matches"."squad_settings_revision" >= 0);--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_home_lineup_source_valid" CHECK ("matches"."home_lineup_source" is null or "matches"."home_lineup_source" in ('generated', 'manual'));--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_away_lineup_source_valid" CHECK ("matches"."away_lineup_source" is null or "matches"."away_lineup_source" in ('generated', 'manual'));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_lineup_view_mode_valid" CHECK ("profiles"."lineup_view_mode" in ('both', 'ours'));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_lineup_view_revision_valid" CHECK ("profiles"."lineup_view_revision" >= 0);
