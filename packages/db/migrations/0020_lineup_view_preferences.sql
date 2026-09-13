CREATE TABLE "lineup_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"match_id" uuid NOT NULL,
	"squad_id" uuid NOT NULL,
	"mode" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lineup_preferences_mode" CHECK ("lineup_preferences"."mode" IN ('both', 'ours'))
);
--> statement-breakpoint
ALTER TABLE "lineup_preferences" ADD CONSTRAINT "lineup_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineup_preferences" ADD CONSTRAINT "lineup_preferences_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineup_preferences" ADD CONSTRAINT "lineup_preferences_squad_id_squads_id_fk" FOREIGN KEY ("squad_id") REFERENCES "public"."squads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lineup_preferences_user_match_side_idx" ON "lineup_preferences" USING btree ("user_id","match_id","squad_id");