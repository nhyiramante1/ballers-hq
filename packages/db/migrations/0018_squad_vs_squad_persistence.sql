ALTER TABLE "match_players" ADD COLUMN "squad_id" uuid;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "away_squad_id" uuid;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "away_squad_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "away_squad_declined_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "match_players" ADD CONSTRAINT "match_players_squad_id_squads_id_fk" FOREIGN KEY ("squad_id") REFERENCES "public"."squads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_away_squad_id_squads_id_fk" FOREIGN KEY ("away_squad_id") REFERENCES "public"."squads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "match_players_match_squad_idx" ON "match_players" USING btree ("match_id","squad_id");--> statement-breakpoint
CREATE INDEX "matches_away_squad_idx" ON "matches" USING btree ("away_squad_id");--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_away_squad_response_exclusive" CHECK ("matches"."away_squad_accepted_at" is null or "matches"."away_squad_declined_at" is null);
