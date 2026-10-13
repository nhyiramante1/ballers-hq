CREATE TABLE "match_mvp_awards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"match_id" uuid NOT NULL,
	"candidate_match_player_id" uuid NOT NULL,
	"vote_count" integer NOT NULL,
	"awarded_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "match_mvp_votes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"match_id" uuid NOT NULL,
	"voter_id" uuid NOT NULL,
	"candidate_match_player_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "match_mvp_awards" ADD CONSTRAINT "match_mvp_awards_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_mvp_awards" ADD CONSTRAINT "match_mvp_awards_candidate_match_player_id_match_players_id_fk" FOREIGN KEY ("candidate_match_player_id") REFERENCES "public"."match_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_mvp_votes" ADD CONSTRAINT "match_mvp_votes_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_mvp_votes" ADD CONSTRAINT "match_mvp_votes_voter_id_users_id_fk" FOREIGN KEY ("voter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_mvp_votes" ADD CONSTRAINT "match_mvp_votes_candidate_match_player_id_match_players_id_fk" FOREIGN KEY ("candidate_match_player_id") REFERENCES "public"."match_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "match_mvp_awards_match_candidate_idx" ON "match_mvp_awards" USING btree ("match_id","candidate_match_player_id");--> statement-breakpoint
CREATE INDEX "match_mvp_awards_candidate_idx" ON "match_mvp_awards" USING btree ("candidate_match_player_id");--> statement-breakpoint
CREATE UNIQUE INDEX "match_mvp_votes_match_voter_idx" ON "match_mvp_votes" USING btree ("match_id","voter_id");--> statement-breakpoint
CREATE INDEX "match_mvp_votes_match_candidate_idx" ON "match_mvp_votes" USING btree ("match_id","candidate_match_player_id");