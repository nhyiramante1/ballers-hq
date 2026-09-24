CREATE TABLE "feedback_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"author_id" uuid,
	"text" text NOT NULL,
	"app_version" text NOT NULL,
	"platform" text NOT NULL,
	"rate_limit_key" text NOT NULL,
	"rate_limit_bucket" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_submissions_platform_valid" CHECK ("feedback_submissions"."platform" in ('ios', 'android', 'web'))
);
--> statement-breakpoint
ALTER TABLE "matches" DROP CONSTRAINT "matches_squad_settings_shape";--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "organizer_user_id" uuid;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "home_squad_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "home_squad_declined_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "feedback_submissions" ADD CONSTRAINT "feedback_submissions_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "feedback_submissions_created_idx" ON "feedback_submissions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "feedback_submissions_author_idx" ON "feedback_submissions" USING btree ("author_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "feedback_submissions_rate_bucket_idx" ON "feedback_submissions" USING btree ("rate_limit_key","rate_limit_bucket");--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_organizer_user_id_users_id_fk" FOREIGN KEY ("organizer_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "matches_venue_kickoff_idx" ON "matches" USING btree ("venue_id","kickoff_at");--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_home_squad_response_exclusive" CHECK ("matches"."home_squad_accepted_at" is null or "matches"."home_squad_declined_at" is null);--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_squad_settings_shape" CHECK (
      ("matches"."home_min_players" is null and "matches"."away_min_players" is null and
       "matches"."home_shares_lineup" is null and "matches"."away_shares_lineup" is null and
       "matches"."home_lineup_source" is null and "matches"."away_lineup_source" is null) or
      ("matches"."away_squad_id" is not null and "matches"."organizer_user_id" is null and
       "matches"."home_min_players" is not null and "matches"."home_min_players" between 2 and 30 and
       "matches"."home_shares_lineup" is not null and "matches"."away_shares_lineup" is not null and
       (("matches"."away_squad_accepted_at" is null and "matches"."away_min_players" is null) or
        ("matches"."away_squad_accepted_at" is not null and "matches"."away_min_players" is not null and
         "matches"."away_min_players" between 2 and 30))) or
      ("matches"."away_squad_id" is not null and "matches"."organizer_user_id" is not null and
       (("matches"."home_squad_accepted_at" is null and "matches"."home_min_players" is null and "matches"."home_shares_lineup" is null) or
        ("matches"."home_squad_accepted_at" is not null and "matches"."home_min_players" between 2 and 30 and "matches"."home_shares_lineup" is not null)) and
       (("matches"."away_squad_accepted_at" is null and "matches"."away_min_players" is null and "matches"."away_shares_lineup" is null) or
        ("matches"."away_squad_accepted_at" is not null and "matches"."away_min_players" between 2 and 30 and "matches"."away_shares_lineup" is not null)))
    );