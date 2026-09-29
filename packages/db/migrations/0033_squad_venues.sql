ALTER TABLE "venues" ADD COLUMN "squad_id" uuid;--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "added_by" uuid;--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "pitch_count" integer;--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_squad_id_squads_id_fk" FOREIGN KEY ("squad_id") REFERENCES "public"."squads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "venues_squad_idx" ON "venues" USING btree ("squad_id");--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_pitch_count_valid" CHECK ("venues"."pitch_count" is null or "venues"."pitch_count" between 1 and 12);