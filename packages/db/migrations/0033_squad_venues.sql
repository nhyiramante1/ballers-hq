ALTER TABLE "moderation_reports" DROP CONSTRAINT "moderation_reports_one_target";--> statement-breakpoint
ALTER TABLE "moderation_reports" ADD COLUMN "target_venue_id" uuid;--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "squad_id" uuid;--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "added_by" uuid;--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "pitch_count" integer;--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_squad_id_squads_id_fk" FOREIGN KEY ("squad_id") REFERENCES "public"."squads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "moderation_reports_target_venue_idx" ON "moderation_reports" USING btree ("target_venue_id");--> statement-breakpoint
CREATE UNIQUE INDEX "moderation_reports_open_venue_idx" ON "moderation_reports" USING btree ("reporter_id","target_venue_id","category") WHERE "moderation_reports"."target_venue_id" is not null and "moderation_reports"."status" in ('open', 'reviewing');--> statement-breakpoint
CREATE INDEX "venues_squad_idx" ON "venues" USING btree ("squad_id");--> statement-breakpoint
ALTER TABLE "moderation_reports" ADD CONSTRAINT "moderation_reports_one_target" CHECK ((("moderation_reports"."target_user_id" is not null)::int + ("moderation_reports"."target_squad_id" is not null)::int + ("moderation_reports"."target_match_id" is not null)::int + ("moderation_reports"."target_venue_id" is not null)::int) = 1);--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_pitch_count_valid" CHECK ("venues"."pitch_count" is null or "venues"."pitch_count" between 1 and 12);