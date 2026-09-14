-- CV-187 slice 1. Deliberately unnumbered: the merge seat assigns the sequence after consent.
ALTER TABLE "matches" ADD COLUMN "result_outcome" text;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "result_home_score" integer;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "result_away_score" integer;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "result_reported_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "result_challenge_closes_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "result_disputed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "result_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_result_revision_valid" CHECK ("matches"."result_revision" >= 0);--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_result_outcome_valid" CHECK ("matches"."result_outcome" is null or "matches"."result_outcome" in ('home_win', 'draw', 'away_win'));--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_result_core_complete" CHECK (
  ("matches"."result_revision" = 0 and "matches"."result_outcome" is null and
   "matches"."result_reported_at" is null and "matches"."result_challenge_closes_at" is null and
   "matches"."result_disputed_at" is null and "matches"."result_home_score" is null and
   "matches"."result_away_score" is null) or
  ("matches"."result_revision" > 0 and "matches"."result_outcome" is not null and
   "matches"."result_reported_at" is not null and "matches"."result_challenge_closes_at" is not null)
);--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_result_score_complete" CHECK (
  ("matches"."result_home_score" is null and "matches"."result_away_score" is null) or
  ("matches"."result_home_score" is not null and "matches"."result_away_score" is not null and
   "matches"."result_home_score" between 0 and 99 and "matches"."result_away_score" between 0 and 99 and
   (("matches"."result_home_score" > "matches"."result_away_score" and "matches"."result_outcome" = 'home_win') or
    ("matches"."result_home_score" = "matches"."result_away_score" and "matches"."result_outcome" = 'draw') or
    ("matches"."result_home_score" < "matches"."result_away_score" and "matches"."result_outcome" = 'away_win')))
);--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_result_requires_accepted_squad_match" CHECK (
  "matches"."result_revision" = 0 or
  ("matches"."away_squad_id" is not null and "matches"."away_squad_accepted_at" is not null and
   "matches"."away_squad_declined_at" is null and "matches"."cancelled_at" is null)
);
