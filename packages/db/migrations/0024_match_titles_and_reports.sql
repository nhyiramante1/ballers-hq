ALTER TABLE "moderation_reports" DROP CONSTRAINT "moderation_reports_one_target";--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "moderation_reports" ADD COLUMN "target_match_id" uuid;--> statement-breakpoint
CREATE INDEX "moderation_reports_target_match_idx" ON "moderation_reports" USING btree ("target_match_id");--> statement-breakpoint
CREATE UNIQUE INDEX "moderation_reports_open_match_idx" ON "moderation_reports" USING btree ("reporter_id","target_match_id","category") WHERE "moderation_reports"."target_match_id" is not null and "moderation_reports"."status" in ('open', 'reviewing');--> statement-breakpoint
ALTER TABLE "moderation_reports" ADD CONSTRAINT "moderation_reports_one_target" CHECK ((("moderation_reports"."target_user_id" is not null)::int + ("moderation_reports"."target_squad_id" is not null)::int + ("moderation_reports"."target_match_id" is not null)::int) = 1);