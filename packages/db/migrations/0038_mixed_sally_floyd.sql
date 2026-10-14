ALTER TABLE "matches" DROP CONSTRAINT "matches_result_requires_accepted_squad_match";--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_result_requires_accepted_squad_match" CHECK (
      "matches"."result_revision" = 0 or
      ("matches"."away_squad_id" is not null and "matches"."away_squad_accepted_at" is not null and
       "matches"."away_squad_declined_at" is null and "matches"."cancelled_at" is null) or
      ("matches"."away_squad_id" is null and "matches"."opponent_name" is not null and "matches"."cancelled_at" is null)
    );