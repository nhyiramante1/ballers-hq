ALTER TABLE "matches" ADD COLUMN "result_reported_by" uuid;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "result_disputed_by_squad_id" uuid;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_result_reported_by_users_id_fk" FOREIGN KEY ("result_reported_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_result_disputed_by_squad_id_squads_id_fk" FOREIGN KEY ("result_disputed_by_squad_id") REFERENCES "public"."squads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- A dispute filed before this column existed has no recorded owner, and none can be
-- derived: result_reported_by is new in this same migration, so it is null on every
-- legacy row. Attribute those to the home squad, which is non-null on any squad match
-- that can hold a result, so the row stays valid and remains withdrawable by a side.
UPDATE "matches" SET "result_disputed_by_squad_id" = "squad_id"
  WHERE "result_disputed_at" is not null and "result_disputed_by_squad_id" is null;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_result_dispute_owner_complete" CHECK (
      ("matches"."result_disputed_at" is null and "matches"."result_disputed_by_squad_id" is null) or
      ("matches"."result_disputed_at" is not null and "matches"."result_disputed_by_squad_id" is not null and
       ("matches"."result_disputed_by_squad_id" = "matches"."squad_id" or "matches"."result_disputed_by_squad_id" = "matches"."away_squad_id"))
    );