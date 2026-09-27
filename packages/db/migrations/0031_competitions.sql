CREATE TABLE "competition_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"competition_id" uuid NOT NULL,
	"squad_id" uuid NOT NULL,
	"seed" integer NOT NULL,
	"invited_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	"declined_at" timestamp with time zone,
	"responded_by" uuid,
	CONSTRAINT "competition_entries_seed_valid" CHECK ("competition_entries"."seed" > 0),
	CONSTRAINT "competition_entries_response_exclusive" CHECK ("competition_entries"."accepted_at" is null or "competition_entries"."declined_at" is null),
	CONSTRAINT "competition_entries_response_actor_complete" CHECK (
      ("competition_entries"."accepted_at" is null and "competition_entries"."declined_at" is null and "competition_entries"."responded_by" is null) or
      (("competition_entries"."accepted_at" is not null or "competition_entries"."declined_at" is not null) and "competition_entries"."responded_by" is not null)
    )
);
--> statement-breakpoint
CREATE TABLE "competitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"format" text NOT NULL,
	"status" text DEFAULT 'inviting' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "competitions_name_length" CHECK (char_length(btrim("competitions"."name")) between 2 and 60),
	CONSTRAINT "competitions_format_valid" CHECK ("competitions"."format" in ('league', 'knockout')),
	CONSTRAINT "competitions_status_valid" CHECK ("competitions"."status" in ('inviting', 'active', 'finished', 'cancelled')),
	CONSTRAINT "competitions_terminal_state" CHECK (
      ("competitions"."status" = 'finished' and "competitions"."finished_at" is not null and "competitions"."cancelled_at" is null) or
      ("competitions"."status" = 'cancelled' and "competitions"."cancelled_at" is not null and "competitions"."finished_at" is null) or
      ("competitions"."status" in ('inviting', 'active') and "competitions"."finished_at" is null and "competitions"."cancelled_at" is null)
    )
);
--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "competition_id" uuid;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "competition_round" integer;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "tiebreak_winner_squad_id" uuid;--> statement-breakpoint
ALTER TABLE "competition_entries" ADD CONSTRAINT "competition_entries_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_entries" ADD CONSTRAINT "competition_entries_squad_id_squads_id_fk" FOREIGN KEY ("squad_id") REFERENCES "public"."squads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_entries" ADD CONSTRAINT "competition_entries_responded_by_users_id_fk" FOREIGN KEY ("responded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_organizer_user_id_users_id_fk" FOREIGN KEY ("organizer_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "competition_entries_competition_squad_idx" ON "competition_entries" USING btree ("competition_id","squad_id");--> statement-breakpoint
CREATE UNIQUE INDEX "competition_entries_competition_seed_idx" ON "competition_entries" USING btree ("competition_id","seed");--> statement-breakpoint
CREATE INDEX "competition_entries_squad_idx" ON "competition_entries" USING btree ("squad_id");--> statement-breakpoint
CREATE INDEX "competitions_organizer_idx" ON "competitions" USING btree ("organizer_user_id");--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_tiebreak_winner_squad_id_squads_id_fk" FOREIGN KEY ("tiebreak_winner_squad_id") REFERENCES "public"."squads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "matches_competition_round_idx" ON "matches" USING btree ("competition_id","competition_round");--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_competition_shape" CHECK (
      ("matches"."competition_id" is null and "matches"."competition_round" is null) or
      ("matches"."competition_id" is not null and "matches"."competition_round" > 0)
    );--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_tiebreak_draw_only" CHECK (
      "matches"."tiebreak_winner_squad_id" is null or
      ("matches"."competition_id" is not null and "matches"."result_outcome" = 'draw' and
       ("matches"."tiebreak_winner_squad_id" = "matches"."squad_id" or "matches"."tiebreak_winner_squad_id" = "matches"."away_squad_id"))
    );