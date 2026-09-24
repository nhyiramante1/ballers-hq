ALTER TABLE "matches" DROP CONSTRAINT "matches_result_core_complete";--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "result_forfeited_side" text;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_result_forfeit_valid" CHECK (coalesce((
      ("matches"."result_forfeited_side" is null and ("matches"."result_revision" = 0 or "matches"."result_outcome" is not null)) or
      ("matches"."result_forfeited_side" = 'home' and "matches"."result_outcome" = 'away_win' and "matches"."result_home_score" is null and "matches"."result_away_score" is null) or
      ("matches"."result_forfeited_side" = 'away' and "matches"."result_outcome" = 'home_win' and "matches"."result_home_score" is null and "matches"."result_away_score" is null) or
      ("matches"."result_forfeited_side" = 'both' and "matches"."result_outcome" is null and "matches"."result_home_score" is null and "matches"."result_away_score" is null)
    ), false));--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_result_core_complete" CHECK (
      ("matches"."result_revision" = 0 and "matches"."result_outcome" is null and "matches"."result_reported_at" is null and
       "matches"."result_challenge_closes_at" is null and "matches"."result_disputed_at" is null and
       "matches"."result_home_score" is null and "matches"."result_away_score" is null and "matches"."result_forfeited_side" is null) or
      ("matches"."result_revision" > 0 and ("matches"."result_outcome" is not null or "matches"."result_forfeited_side" = 'both') and "matches"."result_reported_at" is not null and
       "matches"."result_challenge_closes_at" is not null)
    );